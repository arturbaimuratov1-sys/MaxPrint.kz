import { db } from "../../../lib/db";
import { quote, phoneKey } from "../../../lib/price";
import { createHash, timingSafeEqual } from "node:crypto";
const digest = (s: string) => createHash("sha256").update(s).digest();
export async function POST(req: Request) {
  const secret = process.env.CRM_BOT_SECRET;
  if (
    !secret ||
    secret.length < 32 ||
    !timingSafeEqual(
      digest(req.headers.get("authorization") || ""),
      digest("Bearer " + secret),
    )
  )
    return new Response(null, { status: 401 });
  const data = await req.json().catch(() => null);
  const o = data?.order,
    key = data?.key;
  let price: number;
  try {
    price = quote(o).total;
    if (
      typeof key !== "string" ||
      !/^\d{1,16}:\d{1,16}$/.test(key) ||
      typeof o.name !== "string" ||
      !o.name.trim() ||
      o.name.length > 100 ||
      typeof o.phone !== "string" ||
      !/^\+7\d{10}$/.test(o.phone) ||
      typeof o.comment !== "string" ||
      o.comment.length > 1500
    )
      throw Error();
  } catch {
    return new Response(null, { status: 400 });
  }
  const conn = db();
  conn.exec(
    "CREATE TABLE IF NOT EXISTS telegram_receipts (event TEXT PRIMARY KEY, order_id INTEGER NOT NULL); BEGIN IMMEDIATE",
  );
  try {
    let id = conn
      .prepare("SELECT order_id FROM telegram_receipts WHERE event=?")
      .get(key)?.order_id;
    if (!id) {
      if (o.price !== price) {
        conn.exec("ROLLBACK");
        return new Response(null, { status: 409 });
      }
      id = conn
        .prepare(
          "INSERT INTO orders (name,phone,kind,size,format,qty,comment,notes,paid,status,deadline,price,source,created,version) VALUES (?,?,?,?,?,?,?,'',0,0,'',?,'Telegram',?,1)",
        )
        .run(
          o.name.trim(),
          "+7" + phoneKey(o.phone),
          o.kind,
          o.size,
          o.format,
          o.qty,
          o.comment,
          price,
          new Date().toISOString(),
        ).lastInsertRowid;
      conn.prepare("INSERT INTO telegram_receipts VALUES (?,?)").run(key, id);
    }
    conn.exec("COMMIT");
    return Response.json({ id: Number(id) });
  } catch (e) {
    conn.exec("ROLLBACK");
    throw e;
  }
}
