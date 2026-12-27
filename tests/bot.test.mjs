import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { saveConfig, publicConfig, config } from "../lib/bot-config.ts";
import { dialog, answer } from "../bot/dialog.mjs";
import { quote } from "../lib/price.ts";
test("Секреты не возвращаются в CRM и сохраняются при смене текста", () => {
  const db = new DatabaseSync(":memory:");
  const c = {
    ...config(db),
    token: "123456:" + "a".repeat(30),
    key: "sk-" + "b".repeat(30),
    enabled: true,
    ai: true,
  };
  const result = saveConfig(db, c);
  assert.equal("key" in result, false);
  assert.equal("token" in result, false);
  saveConfig(db, { ...c, key: "", token: "", hello: "Привет!" });
  assert.equal(config(db).key, c.key);
  assert.throws(() => saveConfig(db, { ...c, clearKey: true }));
  db.close();
});
test("Telegram рассчитывает все виды печати, проверяет телефон и принимает заказ только после подтверждения", () => {
  for (const [steps, total] of [
    [["Готовые тиражи", "8", "100 × 100 см", "1"], 6000],
    [["Печать по площади", "5", "5"], 25000],
    [["UV DTF печать", "Рулон · ширина 30 см", "10"], 75000],
  ]) {
    let r = dialog(null, "/price", {});
    for (const step of steps) r = dialog(r.state, step, {});
    assert.equal(quote(r.state).total, total);
    assert.equal(dialog(r.state, "Отмена", { hello: "ok" }).state, undefined);
    for (const step of ["Оставить заявку", "Демо", "123"])
      r = dialog(r.state, step, {});
    assert.equal(r.order, undefined);
    assert.equal(
      dialog(r.state, "8 700 000 00 00", {}).order.phone,
      "+77000000000",
    );
  }
});
test("ИИ получает только вопрос и корректно обрабатывает отказ API", async () => {
  let calls = 0;
  const mock = async (url, init) => {
    calls++;
    assert.equal(JSON.parse(init.body).input, "Что такое винил?");
    return Response.json({
      output: [{ content: [{ type: "output_text", text: "Тест" }] }],
    });
  };
  assert.equal(await answer("Что такое винил?", {}, mock), "Тест");
  await answer("Телефон +7 700 000 00 00", {}, mock);
  assert.equal(calls, 1);
  assert.match(
    await answer("Сроки?", {}, async () => Response.error()),
    /manager/,
  );
});
