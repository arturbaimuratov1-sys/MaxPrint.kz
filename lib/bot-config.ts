import type { DatabaseSync } from "node:sqlite";
const defaults = {
  enabled: false,
  ai: false,
  token: "",
  key: "",
  model: "gpt-4.1-mini",
  hello:
    "Здравствуйте! Я помощник MaxPrint.kz. Помогу подобрать наклейки и рассчитать стоимость.",
  prompt: "Отвечай кратко на языке клиента. Помогай выбрать винил или UV DTF.",
};
export function config(db: DatabaseSync): typeof defaults {
  db.exec(
    "CREATE TABLE IF NOT EXISTS bot (id INTEGER PRIMARY KEY, settings TEXT, heartbeat INTEGER, state TEXT); INSERT OR IGNORE INTO bot(id,settings) VALUES (1,'{}')",
  );
  return {
    ...defaults,
    ...JSON.parse(
      String(db.prepare("SELECT settings FROM bot WHERE id=1").get()!.settings),
    ),
  };
}
export function publicConfig(db: DatabaseSync) {
  const { token, key, ...fields } = config(db);
  const row = db.prepare("SELECT heartbeat,state FROM bot WHERE id=1").get()!;
  return {
    ...fields,
    hasToken: !!token,
    hasKey: !!key,
    state:
      Date.now() - Number(row.heartbeat) < 60000
        ? String(row.state)
        : "Процесс бота не запущен",
  };
}
export function saveConfig(db: DatabaseSync, input: Record<string, unknown>) {
  const old = config(db);
  function text(name: string, max: number) {
    const s = input[name];
    if (typeof s !== "string" || s.length > max) throw Error();
    return s.trim();
  }
  const token = input.clearToken ? "" : text("token", 256) || old.token,
    key = input.clearKey ? "" : text("key", 512) || old.key;
  const enabled = input.enabled === true,
    ai = input.ai === true,
    model = text("model", 80),
    hello = text("hello", 500),
    prompt = text("prompt", 1500);
  if (
    (enabled && !token) ||
    (ai && !key) ||
    (token && !/^\d+:[\w-]{20,}$/.test(token)) ||
    (key && !/^sk-[\w-]{12,}$/.test(key)) ||
    !hello ||
    !/^gpt-[a-z0-9.-]+$/.test(model)
  )
    throw Error();
  db.prepare(
    "UPDATE bot SET settings=?,state='Применение настроек…' WHERE id=1",
  ).run(JSON.stringify({ token, key, enabled, ai, model, hello, prompt }));
  return publicConfig(db);
}
