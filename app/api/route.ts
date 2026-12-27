import { DatabaseSync } from "node:sqlite";
import { publicConfig, saveConfig } from "../../lib/bot-config";
import { randomBytes, timingSafeEqual, createHash } from "node:crypto";
import { mkdirSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { quote, statuses, phoneKey, type Order } from "../../lib/price";
export const runtime = "nodejs";
const directory = process.env.MAXPRINT_DIR || "data";
let instance: DatabaseSync;
function db() {
  if (instance) return instance;
  mkdirSync(directory, { recursive: true });
  const handle = new DatabaseSync(directory + "/maxprint.sqlite");
  handle.exec(`PRAGMA busy_timeout=4000;
 PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, phone TEXT, kind INTEGER, size INTEGER, format INTEGER, qty INTEGER, comment TEXT, notes TEXT, paid INTEGER, status INTEGER, deadline TEXT, source TEXT, created TEXT, version INTEGER, price INTEGER);
 CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires INTEGER);
 CREATE TABLE IF NOT EXISTS attempts (type TEXT, ts INTEGER);`);
  if (
    !handle
      .prepare("PRAGMA table_info(orders)")
      .all()
      .some((column) => column.name === "price")
  )
    handle.exec("ALTER TABLE orders ADD COLUMN price INTEGER");
  instance = handle;
  return handle;
}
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
  if (req.nextUrl.searchParams.has("bot")) return reply(publicConfig(db()));
  return reply({
    orders: db().prepare("SELECT * FROM orders ORDER BY id DESC").all(),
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
  if (action === "bot") {
    if (!authorized(req)) return denied();
    try {
      return reply(saveConfig(db(), body.values));
    } catch {
      return reply(
        {
          error:
            "Проверьте токен, ключ, модель и приветствие. Перед удалением ключа отключите соответствующую функцию.",
        },
        400,
      );
    }
  }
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
        "UPDATE orders SET name=?,phone=?,kind=?,size=?,format=?,qty=?,comment=?,notes=?,paid=?,status=?,deadline=?,price=?,version=version+1 WHERE id=? AND version=?",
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
