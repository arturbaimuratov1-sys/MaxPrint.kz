import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { setTimeout as pause } from "node:timers/promises";
import { dialog, answer } from "./dialog.mjs";
import { config } from "../lib/bot-config.ts";
import { quote, wa } from "../lib/price.ts";
const dir = process.env.MAXPRINT_DIR || "data";
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(dir + "/maxprint.sqlite");
db.exec(
  "PRAGMA busy_timeout=4000; CREATE TABLE IF NOT EXISTS offsets(bot TEXT PRIMARY KEY, offset INTEGER)",
);
const sessions = new Map();
const status = (text) =>
  db
    .prepare("UPDATE bot SET heartbeat=?,state=? WHERE id=1")
    .run(Date.now(), text);
let budget = [],
  active = "";
async function call(token, method, params) {
  const r = await fetch("https://api.telegram.org/bot" + token + "/" + method, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(22000),
  });
  if (!r.ok) throw Error(String(r.status));
  const body = await r.json();
  if (!body.ok) throw Error();
  return body.result;
}
async function handle(c, bot, u) {
  const msg = u.message,
    id = msg?.chat.id;
  const key = bot + ":" + id;
  let result;
  if (msg?.chat.type === "private" && msg.text && !msg.from?.is_bot) {
    const s = sessions.get(key);
    result = dialog(
      s?.expires > Date.now() ? s.state : null,
      msg.text.trim(),
      c,
    );
    if ("ask" in result) {
      budget = budget.filter((b) => b.at > Date.now() - 60000);
      if (
        budget.length >= 20 ||
        budget.filter((b) => b.key === key).length >= 3
      )
        result = { text: "Повторите через минуту или нажмите /price." };
      else {
        budget.push({ key, at: Date.now() });
        result = { text: await answer(result.ask, c) };
      }
    }
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    const changed = db
      .prepare(
        "INSERT INTO offsets VALUES (?,?) ON CONFLICT(bot) DO UPDATE SET offset=excluded.offset WHERE offsets.offset<excluded.offset",
      )
      .run(bot, u.update_id + 1).changes;
    if (!changed) {
      db.exec("ROLLBACK");
      return;
    }
    if (result?.order) {
      const o = result.order;
      const row = db
        .prepare(
          "INSERT INTO orders (name,phone,kind,size,format,qty,comment,notes,paid,status,deadline,price,source,created,version) VALUES (?,?,?,?,?,?,'','',0,0,'',?,'Telegram',?,1)",
        )
        .run(
          o.name,
          o.phone,
          o.kind,
          o.size,
          o.format,
          o.qty,
          quote(o).total,
          new Date().toISOString(),
        );
      result.text =
        "Заявка №" +
        row.lastInsertRowid +
        " принята. Пришлите макет с номером заявки в WhatsApp " +
        wa;
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  if (!result) return;
  if (result.state)
    sessions.set(key, { state: result.state, expires: Date.now() + 1800000 });
  else sessions.delete(key);
  const buttons = result.buttons;
  await call(c.token, "sendMessage", {
    chat_id: id,
    text: result.text,
    reply_markup: buttons
      ? { keyboard: buttons.map((text) => [{ text }]), resize_keyboard: true }
      : undefined,
  });
}
while (true) {
  try {
    const c = config(db);
    if (!c.enabled) {
      status("Бот выключен");
      sessions.clear();
      active = "";
      await pause(3000);
      continue;
    }
    const bot = c.token.split(":")[0];
    if (active !== bot) {
      sessions.clear();
      active = bot;
      status("Подключение к Telegram…");
    }
    for (const [key, s] of sessions)
      if (s.expires < Date.now()) sessions.delete(key);
    const offset = db
      .prepare("SELECT offset FROM offsets WHERE bot=?")
      .get(bot)?.offset;
    const updates = await call(c.token, "getUpdates", {
      offset,
      timeout: 10,
      limit: 5,
      allowed_updates: ["message"],
    });
    status("Telegram подключён");
    for (const u of updates) {
      const current = config(db);
      if (!current.enabled || current.token !== c.token) break;
      await handle(current, bot, u);
    }
  } catch (e) {
    status(
      e.message === "409"
        ? "Конфликт webhook или второго процесса"
        : e.message === "401"
          ? "Проверьте токен"
          : "Ошибка соединения или обработки. Повтор через 10 секунд.",
    );
    await pause(10000);
  }
}
