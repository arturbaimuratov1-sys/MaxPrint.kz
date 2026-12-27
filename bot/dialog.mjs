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
  if (["/start", "/cancel", "Отмена"].includes(text))
    return menu(
      c.hello +
        "\nНапишите, что хотите напечатать, или нажмите «Рассчитать». Вопросы обрабатывает DeepSeek. Контакты вводите только при оформлении.",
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
  if (
    !s ||
    s.stage === "chat" ||
    (s.stage === "confirm" && text !== "Оставить заявку")
  )
    return { ask: text.replace(/^\/ask\s*/, "") };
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

      return proposal({ ...s, qty: +text });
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
      return next(
        "review",
        quote(s).label +
          " · " +
          money(quote(s).total) +
          "\n" +
          s.name +
          " · +7" +
          digits +
          "\nПередать заявку менеджеру?",
        ["Подтвердить заказ"],
        { phone: "+7" + digits },
      );
    }
    case "review": {
      if (text !== "Подтвердить заказ") return repeat();
      const { kind, size, format, qty, phone, name, comment = "" } = s;
      return {
        order: {
          kind,
          size,
          format,
          qty,
          phone,
          name,
          comment,
          price: quote(s).total,
        },
        buttons: main,
      };
    }
  }
}

export function proposal(spec) {
  const q = quote(spec);
  return {
    text: [
      q.label,
      q.amount,
      "Предварительно " + money(q.total),
      "Итог подтвердит менеджер. Оставить заявку?",
    ]
      .filter(Boolean)
      .join("\n"),
    buttons: ["Оставить заявку", "Рассчитать", "Отмена"],
    state: { ...spec, stage: "confirm" },
  };
}
const system = `Ты консультант типографии MaxPrint.kz в Казахстане. Общайся кратко и доброжелательно на языке клиента (русский или казахский). Помоги выбрать материал по задаче. Виниловые наклейки подходят для упаковки и рекламы, UV DTF для переноса без фона на гладкие твёрдые поверхности, например кружки. Для текстиля, нестандартных задач и сроков направляй к /manager. Не придумывай цены, адреса и условия. Не запрашивай контакты. Не подтверждай оформление. Для пошагового расчёта есть /price.
Верни json: {"reply":"консультация или один уточняющий вопрос","spec":null}. Когда клиент хочет расчёт и явно указал все параметры, верни spec объект {"kind":0,"size":5,"format":0,"qty":1} по правилам ниже. Не угадывай недостающие параметры, не путай штуки с листами.
kind=0 винил готовыми листами: size диаметр 4,5,6,7,8 см; format=0 лист 50×100 см или 1 лист 100×100 см; qty число листов. Количество на малом листе соответственно 300,200,150,125,75, на большом вдвое больше.
kind=1 винил по площади: size тот же, format=0, qty целые м².
kind=2 UV DTF: size всегда 5 как техническое поле, format=0 A4, 1 A3, 2 рулон шириной 30 см; qty целые листы или погонные метры. Цену считает программа, не пиши суммы.`;
export async function answer(question, c, history = [], request = fetch) {
  const fallback = () =>
    menu(
      "Консультация сейчас недоступна. Для расчёта нажмите /price, для связи с менеджером — /manager.",
    );
  if (
    !question ||
    question.length > 900 ||
    /(?:\d[ ()+-]*){7}|@|https?:/i.test(question)
  )
    return menu("Пришлите короткий вопрос без ссылок, телефонов и адресов.");
  const messages = [...history.slice(-8), { role: "user", content: question }];
  try {
    const r = await request("https://api.deepseek.com/chat/completions", {
      method: "POST",
      signal: AbortSignal.timeout(25000),
      headers: {
        Authorization: "Bearer " + c.key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: c.model,
        thinking: { type: "disabled" },
        response_format: { type: "json_object" },
        max_tokens: 550,
        messages: [
          { role: "system", content: system + "\n" + (c.prompt || "") },
          ...messages,
        ],
      }),
    });
    if (!r.ok) return fallback();
    const raw = (await r.json()).choices[0].message.content;
    const { reply, spec } = JSON.parse(raw);
    const past = [...messages, { role: "assistant", content: raw }];
    if (spec) {
      const { kind, size, format, qty } = spec;
      return proposal({ kind, size, format, qty, history: past });
    }
    if (typeof reply !== "string" || !reply.trim()) return fallback();
    return {
      ...menu(reply.slice(0, 3200)),
      state: { stage: "chat", history: past },
    };
  } catch {
    return fallback();
  }
}
