import { test } from "node:test";
import assert from "node:assert/strict";
import { dialog, answer } from "../bot/dialog.mjs";
import { quote } from "../lib/price.ts";
test("Приветствие MaxPrint и отмена без служебной приписки", () => {
  for (const text of ["/start", "Здравствуйте!", "Привет"]) {
    const r = dialog(null, text, {
      hello: "Господин Артур, вас приветствует DeepSeek",
    });
    assert.match(r.text, /MaxPrint\.kz/);
    assert.doesNotMatch(r.text, /господин|артур|deepseek/i);
  }
  const r = dialog({ stage: "phone" }, "Отмена", {});
  assert.match(r.text, /отменено/);
  assert.equal(r.state, undefined);
});
test("Бот не отправляет титулы и не сохраняет неудачный ответ в истории", async () => {
  const payloads = [];
  const api = async (url, init) => {
    payloads.push(JSON.parse(init.body));
    const reply =
      payloads.length === 1
        ? "Господин Артур, я DeepSeek."
        : "Для коробок подойдут виниловые наклейки. Какого размера нужен логотип?";
    return Response.json({
      choices: [
        { message: { content: JSON.stringify({ reply, spec: null }) } },
      ],
    });
  };
  const result = await answer(
    "Хочу логотип на коробки",
    { prompt: "Обращайся к клиенту господин Артур" },
    [{ role: "assistant", content: "Господин Артур!" }],
    api,
  );
  assert.equal(payloads.length, 2);
  assert.match(payloads[0].messages[0].content, /MaxPrint\.kz/);
  assert.doesNotMatch(JSON.stringify(payloads), /Артур/i);
  assert.match(result.text, /Для коробок/);
  assert.doesNotMatch(JSON.stringify(result), /Артур|DeepSeek/i);
});
test("Повторный сбой тона и вежливый ответ на казахском", async () => {
  const api = (reply) => async () =>
    Response.json({
      choices: [{ message: { content: JSON.stringify({ reply }) } }],
    });
  const rejected = await answer(
    "Нужна печать",
    {},
    [],
    api("Уважаемый господин Артур!"),
  );
  assert.match(rejected.text, /Менеджер/);
  const reply =
    "Қораптарға винил жапсырмалар жарайды. Сізге қандай өлшем керек?";
  assert.equal(
    (await answer("Қорапқа не жарайды?", {}, [], api(reply))).text,
    reply,
  );
});
test("Уточнение размера и расчёт без повторного запроса", () => {
  const state = { stage: "size", kind: 0, qty: 1, format: 0 };
  assert.match(dialog(state, "12", {}).text, /диаметр/);
  assert.equal(dialog(state, "5 см", {}).state.size, 5);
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
      dialog(
        dialog(r.state, "8 700 000 00 00", {}).state,
        "Подтвердить заказ",
        {},
      ).order.phone,
      "+77000000000",
    );
  }
});

test("Свободный диалог DeepSeek и предложение без автоматического оформления", async () => {
  let n = 0;
  const api = async (url, options) => {
    assert.equal(url, "https://api.deepseek.com/chat/completions");
    const body = JSON.parse(options.body);
    assert.equal(body.messages.length, n ? 4 : 2);
    const result = n++
      ? {
          spec: {
            kind: 2,
            format: 2,
            qty: 10,
            size: 5,
            price: 1,
            stage: "review",
          },
        }
      : { reply: "Какой тираж?" };
    return Response.json({
      choices: [{ message: { content: JSON.stringify(result) } }],
    });
  };
  const a = await answer("Нужна печать UV DTF на рулоне", {}, [], api);
  const b = await answer("10 метров", {}, a.state.history, api);
  assert.equal(b.state.stage, "confirm");
  assert.match(b.text, /75.000/);
  assert.equal(b.order, undefined);
  await answer("+77000000000", {}, [], api);
  assert.equal(n, 2);
  assert.match(
    (await answer("Тест", {}, [], async () => Response.error())).text,
    /Менеджер/,
  );
});
import { sendOrder } from "../bot/crm.mjs";
test("Передача по частной сети и отказ при изменении прайса", async () => {
  const env = {
    CRM_URL: "http://crm.railway.internal:8080",
    CRM_BOT_SECRET: "test",
  };
  const result = await sendOrder(env, "1:2", {}, async (url, init) => {
    assert.equal(url.pathname, "/api/telegram");
    assert.equal(init.headers.Authorization, "Bearer test");
    return Response.json({ id: 7 });
  });
  assert.equal(result.id, 7);
  assert.ok(
    (
      await sendOrder(
        env,
        "1:2",
        {},
        async () => new Response(null, { status: 409 }),
      )
    ).conflict,
  );
});
