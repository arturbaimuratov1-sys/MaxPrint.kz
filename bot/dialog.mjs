import {
  quote,
  initial,
  phoneKey,
  money,
  wa,
  kinds,
  sizes,
  uv,
} from "../lib/price.ts";
const formats = ["50 × 100 см", "100 × 100 см"];
const main = ["Рассчитать", "Менеджер"];
const menu = (text, buttons = main) => ({ text, buttons });
export function dialog(s, text, c) {
  if (text === "/start" || text === "/cancel" || text === "Отмена")
    return menu(
      c.hello +
        "\nДля расчёта нажмите «Рассчитать»." +
        (c.ai
          ? "\nЗадать вопрос ИИ — /ask. Текст вопроса передаётся OpenAI, не указывайте личные данные."
          : ""),
    );
  if (text === "Менеджер" || text === "/manager")
    return menu("Свяжитесь с менеджером MaxPrint.kz в WhatsApp " + wa);
  const next = (stage, prompt, choices = [], patch = {}) => ({
    text: prompt,
    buttons: [...choices, "Отмена"],
    state: { ...s, ...patch, stage },
  });
  if (text === "/price" || text === "Рассчитать")
    return next(
      "kind",
      "Выберите вид печати. Первые два варианта — винил.",
      kinds,
      initial,
    );
  if (!s) {
    if (text.startsWith("/ask ") && c.ai) return { ask: text.slice(5).trim() };
    return menu(
      c.ai
        ? "Напишите /ask и ваш вопрос о печати. Вопрос передаётся OpenAI. Не указывайте личные данные. Для заказа нажмите «Рассчитать»."
        : "Выберите расчёт или связь с менеджером.",
    );
  }
  const repeat = () => ({
    text: "Проверьте ответ или нажмите «Отмена».",
    state: s,
  });
  const qty = (format) =>
    next(
      "qty",
      "Введите целое количество " +
        (s.kind === 1
          ? "квадратных метров"
          : format === 2
            ? "погонных метров"
            : "листов") +
        " от 1 до 9999.",
      [],
      { format },
    );
  switch (s.stage) {
    case "kind": {
      const kind = kinds.indexOf(text);
      if (kind < 0) return repeat();
      return kind === 2
        ? next("format", "Выберите формат UV DTF.", uv, { kind })
        : next("size", "Размер наклейки в сантиметрах?", sizes.map(String), {
            kind,
          });
    }
    case "size": {
      if (!sizes.includes(+text)) return repeat();
      return s.kind === 1
        ? { ...qty(0), state: { ...s, stage: "qty", size: +text } }
        : next("format", "Выберите лист.", formats, { size: +text });
    }
    case "format": {
      const i = (s.kind === 2 ? uv : formats).indexOf(text);
      return i < 0 ? repeat() : qty(i);
    }
    case "qty": {
      if (!/^[1-9]\d{0,3}$/.test(text)) return repeat();
      const q = quote({ ...s, qty: +text });
      return next(
        "confirm",
        [
          q.label,
          q.amount,
          "Предварительно " + money(q.total),
          "Итог подтвердит менеджер. Оставить заявку?",
        ]
          .filter(Boolean)
          .join("\n"),
        ["Оставить заявку"],
        { qty: +text },
      );
    }
    case "confirm":
      return text === "Оставить заявку"
        ? next("name", "Как к вам обращаться?")
        : repeat();
    case "name":
      return text.length && text.length <= 100
        ? next(
            "phone",
            "Укажите телефон +7 для связи. Отправляя номер, вы соглашаетесь на обработку имени и телефона для оформления заявки.",
            [],
            { name: text },
          )
        : repeat();
    case "phone": {
      const digits = phoneKey(text);
      if (!/^[+\d ()-]{10,28}$/.test(text) || !/^\d{10}$/.test(digits))
        return {
          ...repeat(),
          text: "Введите телефон в формате +7 700 000 00 00.",
        };
      return { order: { ...s, phone: "+7" + digits }, buttons: main };
    }
  }
}
export async function answer(question, c, request = fetch) {
  const fallback =
    "Не удалось получить ответ. Для расчёта нажмите /price, для связи с менеджером — /manager.";
  if (
    !question ||
    question.length > 600 ||
    /(?:\d[ ()+-]*){7}|@|https?:/i.test(question)
  )
    return "Пришлите короткий вопрос без ссылок, телефонов и адресов.";
  try {
    const r = await request("https://api.openai.com/v1/responses", {
      method: "POST",
      signal: AbortSignal.timeout(15000),
      headers: {
        Authorization: "Bearer " + c.key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: c.model,
        store: false,
        max_output_tokens: 400,
        instructions:
          "Ты ИИ-консультант типографии MaxPrint.kz. " +
          c.prompt +
          " Отвечай только о виниловых наклейках и UV DTF. Для всех цен и заявок направляй в /price. Не называй цены, сроки, адреса, контакты, не обещай доставку и не подтверждай заказ. Для макета и нестандартных запросов предложи /manager. Не собирай персональные данные.",
        input: question,
      }),
    });
    if (!r.ok) return fallback;
    const data = await r.json();
    return (
      data.output
        .flatMap((item) => item.content || [])
        .find((part) => part.type === "output_text")
        ?.text?.slice(0, 3500) || fallback
    );
  } catch {
    return fallback;
  }
}
