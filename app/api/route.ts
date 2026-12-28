import { db, directory } from "../../lib/db";
import { randomBytes, timingSafeEqual, createHash } from "node:crypto";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { quote, statuses, phoneKey, type Order } from "../../lib/price";
export const runtime = "nodejs";
function secret() {
  if (process.env.CRM_PASSWORD) return process.env.CRM_PASSWORD;
  const path = directory + "/crm-password.txt";
  if (!existsSync(path))
    writeFileSync(path, randomBytes(18).toString("base64url"), {
      flag: "wx",
      mode: 0o600,
    });
  return readFileSync(path, "utf8").trim();
}
const hash = (s: string) => createHash("sha256").update(s).digest();
const token = (req: NextRequest) =>
  hash((req.cookies.get("maxprint")?.value || "") + secret());
const reply = (data: object, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const denied = () => reply({ error: "Войдите в CRM" }, 401);
function authorized(req: NextRequest) {
  return !!db()
    .prepare("SELECT 1 FROM sessions WHERE token=? AND expires>?")
    .get(token(req), Date.now());
}
export function GET(req: NextRequest) {
  if (!authorized(req))
    return req.nextUrl.searchParams.has("session")
      ? reply({ orders: null })
      : denied();
  return reply({
    expenses: db()
      .prepare("SELECT * FROM expenses ORDER BY day DESC,rowid DESC")
      .all(),
    payments: db()
      .prepare(
        "SELECT p.* FROM payments p JOIN orders o ON o.id=p.orderId WHERE o.deletedAt IS NULL ORDER BY p.rowid DESC",
      )
      .all(),
    orders: db()
      .prepare("SELECT * FROM orders WHERE deletedAt IS NULL ORDER BY id DESC")
      .all(),
    trash: db()
      .prepare(
        "SELECT id,version,name,deletedAt FROM orders WHERE deletedAt IS NOT NULL ORDER BY deletedAt DESC",
      )
      .all(),
  });
}
function limited(type: string, limit: number) {
  const now = Date.now();
  db()
    .prepare("DELETE FROM attempts WHERE ts<?")
    .run(now - 60000);
  if (
    Number(
      db().prepare("SELECT COUNT(*) n FROM attempts WHERE type=?").get(type)?.n,
    ) >= limit
  )
    return true;
  db().prepare("INSERT INTO attempts VALUES (?,?)").run(type, now);
  return false;
}
function field(v: unknown, max: number, required = false) {
  if (typeof v !== "string" || v.length > max || (required && !v.trim()))
    throw Error();
  return v.trim();
}
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    (origin && URL.parse(origin)?.host !== req.headers.get("host"))
  )
    return reply({ error: "Запрос отклонён" }, 403);
  if (Number(req.headers.get("content-length")) > 24000)
    return reply({ error: "Слишком большой запрос" }, 413);
  const body = await req.json().catch(() => null);
  if (!body) return reply({ error: "Некорректный запрос" }, 400);
  const { action, password } = body;
  const busy = () =>
    reply({ error: "Слишком много запросов. Повторите через минуту." }, 429);
  if (action === "login") {
    if (limited("login", 10)) return busy();
    if (
      typeof password !== "string" ||
      !password ||
      !timingSafeEqual(hash(password), hash(secret()))
    )
      return reply({ error: "Неверный пароль" }, 401);
    const key = randomBytes(32).toString("hex");
    db().prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());
    db()
      .prepare("INSERT INTO sessions VALUES (?,?)")
      .run(hash(key + secret()), Date.now() + 43200000);
    const res = reply({ ok: true });
    res.cookies.set("maxprint", key, {
      path: "/",
      sameSite: "strict",
      httpOnly: true,
      maxAge: 43200,
      secure:
        req.nextUrl.protocol === "https:" ||
        req.headers.get("x-forwarded-proto") === "https",
    });
    return res;
  }
  if (action === "logout") {
    db().prepare("DELETE FROM sessions WHERE token=?").run(token(req));
    const res = reply({ ok: true });
    res.cookies.delete("maxprint");
    return res;
  }
  if (action === "expense") {
    if (!authorized(req)) return denied();
    const { id, day, category, note, amount, version } = body.expense ?? {};
    if (
      typeof id !== "string" ||
      !/^[-a-f0-9]{36}$/i.test(id) ||
      typeof day !== "string" ||
      !/^\d{4}-\d\d-\d\d$/.test(day) ||
      !Number.isFinite(Date.parse(day)) ||
      new Date(day).toISOString().slice(0, 10) !== day ||
      day < "2000-01-01" ||
      day >
        new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Almaty" }) ||
      !Number.isSafeInteger(amount) ||
      amount < 0 ||
      amount > 999999999 ||
      !Number.isSafeInteger(version) ||
      version < 0 ||
      (!version && !amount) ||
      typeof category !== "string" ||
      !category.trim() ||
      category.length > 60 ||
      typeof note !== "string" ||
      note.length > 300
    )
      return reply(
        { error: "Проверьте дату, сумму и категорию расхода." },
        400,
      );
    const result = version
      ? db()
          .prepare(
            "UPDATE expenses SET day=?,amount=?,category=?,note=?,version=version+1 WHERE id=? AND version=?",
          )
          .run(day, amount, category, note, id, version)
      : db()
          .prepare(
            "INSERT INTO expenses VALUES(?,?,?,?,?,1) ON CONFLICT DO NOTHING",
          )
          .run(id, day, amount, category, note);
    if (!result.changes)
      return reply(
        { error: "Запись уже сохранена или изменена. Обновите страницу." },
        409,
      );
    return reply({ ok: true });
  }
  if (action === "delete" || action === "restore") {
    if (!authorized(req)) return denied();
    const { id, version } = body.order ?? {};
    if (
      !Number.isSafeInteger(id) ||
      id < 1 ||
      !Number.isSafeInteger(version) ||
      version < 1
    )
      return reply({ error: "Некорректный номер или версия заказа." }, 400);
    const removing = action === "delete";
    const result = db()
      .prepare(
        "UPDATE orders SET deletedAt=?,version=version+1 WHERE id=? AND version=? AND (deletedAt IS NULL)=?",
      )
      .run(
        removing ? new Date().toISOString() : null,
        id,
        version,
        Number(removing),
      );
    if (!result.changes)
      return reply(
        { error: "Заказ уже изменён. Обновите список и повторите попытку." },
        409,
      );
    return reply({ id });
  }
  const staff = action === "save";
  if (staff && !authorized(req)) return denied();
  if (!staff && action !== "request")
    return reply({ error: "Неизвестная операция" }, 400);
  if (!staff && limited("request", 25)) return busy();
  const o: Order = body.order;
  let values: (string | number)[];
  try {
    const calculated = quote(o).total;
    const total = staff ? (o.price ?? calculated) : calculated;
    if (!Number.isSafeInteger(total) || total <= 0 || total > 999999999)
      throw Error();
    if (staff && (!Number.isInteger(o.id) || !Number.isInteger(o.version)))
      throw Error();
    const phone = field(o.phone, 28, true);
    if (!/^[+\d ()-]+$/.test(phone) || !/^\d{10}$/.test(phoneKey(phone)))
      throw Error();
    const paid = staff ? o.paid : 0,
      status = staff ? o.status : 0,
      deadline = staff ? field(o.deadline, 10) : "";
    if (
      !Number.isInteger(paid) ||
      paid < 0 ||
      paid > total ||
      !Number.isInteger(status) ||
      !statuses[status] ||
      (deadline && !/^\d{4}-\d\d-\d\d$/.test(deadline))
    )
      throw Error();
    values = [
      field(o.name, 100, true),
      "+7" + phoneKey(phone),
      o.kind,
      o.size,
      o.format,
      o.qty,
      field(o.comment, 1500),
      staff ? field(o.notes, 3000) : "",
      paid,
      status,
      deadline,
      total,
    ];
  } catch {
    return reply(
      { error: "Проверьте имя, телефон, параметры печати и сумму оплаты." },
      400,
    );
  }
  if (staff && o.id) {
    const changes = db()
      .prepare(
        "UPDATE orders SET name=?,phone=?,kind=?,size=?,format=?,qty=?,comment=?,notes=?,paid=?,status=?,deadline=?,price=?,version=version+1 WHERE id=? AND version=? AND deletedAt IS NULL",
      )
      .run(...values, o.id, o.version).changes;
    if (!changes)
      return reply(
        { error: "Заказ уже изменён. Закройте форму и обновите список." },
        409,
      );
    return reply({ id: o.id });
  }
  const result = db()
    .prepare(
      "INSERT INTO orders (name,phone,kind,size,format,qty,comment,notes,paid,status,deadline,price,source,created,version) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)",
    )
    .run(...values, staff ? "CRM" : "Сайт", new Date().toISOString());
  return reply({ id: Number(result.lastInsertRowid) }, 201);
}
