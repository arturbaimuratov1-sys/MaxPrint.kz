import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { setTimeout as pause } from "node:timers/promises";
import { dialog, answer } from "./dialog.mjs";
import { wa } from "../lib/price.ts";
import { sendOrder } from "./crm.mjs";
const env = process.env;
for (const name of [
  "TELEGRAM_BOT_TOKEN",
  "DEEPSEEK_API_KEY",
  "CRM_URL",
  "CRM_BOT_SECRET",
])
  if (!env[name]?.trim()) throw Error("Missing " + name);
if (env.CRM_BOT_SECRET.length < 32)
  throw Error("CRM_BOT_SECRET must be at least 32 characters");
const token = env.TELEGRAM_BOT_TOKEN;
const c = {
  hello: env.BOT_GREETING,
  prompt: env.BOT_PROMPT,
  key: env.DEEPSEEK_API_KEY,
  model: env.DEEPSEEK_MODEL || "deepseek-flash",
};
const dir = env.BOT_DATA_DIR || "data/bot";
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(dir + "/sessions.sqlite");
db.exec(
  "CREATE TABLE IF NOT EXISTS offsets(bot TEXT PRIMARY KEY, offset INTEGER); CREATE TABLE IF NOT EXISTS chats(id TEXT PRIMARY KEY,state TEXT,expires INTEGER)",
);
const bot = token.split(":")[0];
let budget = [];
async function call(method, params) {
  const r = await fetch("https://api.telegram.org/bot" + token + "/" + method, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(35000),
  });
  if (!r.ok) throw Error(String(r.status));
  const body = await r.json();
  if (!body.ok) throw Error();
  return body.result;
}
async function handle(u) {
  const msg = u.message,
    id = msg?.chat.id;
  const key = bot + ":" + id;
  if (msg?.chat.type !== "private" || msg.from?.is_bot) return;
  const row = db
    .prepare("SELECT state FROM chats WHERE id=? AND expires>?")
    .get(key, Date.now());
  const s = row ? JSON.parse(row.state) : null;
  let result = msg.text
    ? dialog(s, msg.text.trim(), c)
    : {
        text: "Пожалуйста, отправьте текст. Для передачи макета нажмите /manager.",
        state: s,
      };
  if ("ask" in result) {
    budget = budget.filter((b) => b.at > Date.now() - 60000);
    if (budget.length >= 30 || budget.filter((b) => b.key === key).length >= 6)
      result = { text: "Повторите через минуту или нажмите /price.", state: s };
    else {
      budget.push({ key, at: Date.now() });
      result = await answer(result.ask, c, s?.history);
    }
  }
  if (result.order) {
    const event = s.event || bot + ":" + u.update_id;
    const receipt = await sendOrder(env, event, result.order);
    if (receipt.id)
      result.text =
        "Заявка №" +
        receipt.id +
        " принята. Пришлите макет с номером заявки в WhatsApp " +
        wa;
    else if (receipt.conflict)
      result.text =
        "Цена изменилась. Нажмите «Рассчитать», чтобы узнать новую стоимость, или выберите «Менеджер».";
    else
      result = {
        text: "Пока не удалось подтвердить приём заявки. Нажмите «Подтвердить заказ» ещё раз. Повторная заявка не появится.",
        state: { ...s, event },
        buttons: ["Подтвердить заказ", "Отмена"],
      };
  }
  // Send the receipt before advancing the cursor. CRM deduplicates retries.
  try {
    await call("sendMessage", {
      chat_id: id,
      text: result.text,
      reply_markup: result.buttons
        ? {
            keyboard: result.buttons.map((text) => [{ text }]),
            resize_keyboard: true,
          }
        : undefined,
    });
  } catch (e) {
    if (!["403", "400"].includes(e.message)) throw e;
  }
  return { key, state: result.state };
}
console.log("MaxPrint Telegram worker started");
while (true) {
  try {
    db.prepare("DELETE FROM chats WHERE expires<=?").run(Date.now());
    const offset = db
      .prepare("SELECT offset FROM offsets WHERE bot=?")
      .get(bot)?.offset;
    const updates = await call("getUpdates", {
      offset,
      timeout: 20,
      limit: 10,
      allowed_updates: ["message"],
    });
    for (const u of updates) {
      const chat = await handle(u);
      db.exec("BEGIN IMMEDIATE");
      try {
        if (chat?.state)
          db.prepare("INSERT OR REPLACE INTO chats VALUES (?,?,?)").run(
            chat.key,
            JSON.stringify(chat.state),
            Date.now() + 1800000,
          );
        else if (chat) db.prepare("DELETE FROM chats WHERE id=?").run(chat.key);
        db.prepare("INSERT OR REPLACE INTO offsets VALUES (?,?)").run(
          bot,
          u.update_id + 1,
        );
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    }
  } catch (e) {
    console.error(
      e.message === "409"
        ? "Check webhook or duplicate bot"
        : e.message === "401"
          ? "Check Telegram token"
          : "Polling error, retrying",
    );
    await pause(5000);
  }
}
