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
const greeting =
  "Здравствуйте! Вы в MaxPrint.kz. Поможем выбрать наклейки и рассчитать стоимость.";
const offBrand =
  /господин|госпож[аеиу]|уважаем[ыа]|мырза|ханым|deep[\s-]*seek|дип[\s-]*сик|(?:^|[\s,!:])(?:артур|artur|arthur)(?=[\s,.!?:]|$)/iu;
const kindPrompt =
  "Что хотите рассчитать? Для виниловых наклеек выберите готовый тираж или печать по площади. Для переноса на предметы выберите UV DTF.";
const sizePrompt =
  "Какого размера нужна наклейка? Выберите диаметр в сантиметрах.";
function description(spec) {
  const { kind, format, size, qty } = spec;
  const material = kind === 2 ? "UV DTF" : "Виниловые наклейки " + size + " см";
  if (kind === 1) return material + " · " + qty + " м²";
  if (kind === 2 && format === 2) return material + " · " + qty + " пог. м";
  const sheet = kind === 2 ? uv[format] : formats[format];
  const unit = new Intl.PluralRules("ru").select(qty);
  return (
    material +
    " · " +
    qty +
    " " +
    { one: "лист", few: "листа", many: "листов" }[unit] +
    " " +
    sheet
  );
}
function welcome(c) {
  const custom = c.hello?.trim();
  return menu(
    (custom && !offBrand.test(custom) ? custom : greeting) +
      "\n\nНа что хотите нанести наклейки? Если уже знаете размер и тираж, напишите их или нажмите «Рассчитать».",
  );
}
export function dialog(s, text, c) {
  if (
    text === "/start" ||
    (!s &&
      /^(привет|здравствуй(те)?|добрый (день|вечер)|доброе утро)[!.\s]*$/iu.test(
        text,
      ))
  )
    return welcome(c);
  if (["/cancel", "Отмена"].includes(text))
    return menu(
      "Оформление отменено. Можете задать вопрос или начать новый расчёт.",
    );
  if (text === "Менеджер" || text === "/manager")
    return menu("Свяжитесь с менеджером MaxPrint.kz в WhatsApp " + wa);
  const next = (stage, prompt, choices = [], patch = {}) => ({
    text: prompt,
    buttons: [...choices, "Отмена"],
    state: { ...s, ...patch, stage },
  });
  if (text === "/price" || text === "Рассчитать")
    return {
      text: kindPrompt,
      buttons: [...kinds, "Отмена"],
      state: { ...initial, stage: "kind" },
    };
  if (
    !s ||
    s.stage === "chat" ||
    (s.stage === "confirm" && text !== "Оставить заявку")
  )
    return { ask: text.replace(/^\/ask\s*/, "") };
  const repeat = (prompt, choices = []) => next(s.stage, prompt, choices);
  const qty = (format) =>
    next(
      "qty",
      "Сколько " +
        (s.kind === 1
          ? "квадратных метров"
          : format === 2
            ? "погонных метров"
            : "листов") +
        " вам нужно? Укажите целое число от 1 до 9999.",
      [],
      { format },
    );
  switch (s.stage) {
    case "kind": {
      const kind = kinds.indexOf(text);
      if (kind < 0) return repeat(kindPrompt, kinds);
      return kind === 2
        ? next("format", "Выберите формат UV DTF.", uv, { kind })
        : next("size", sizePrompt, sizes.map(String), {
            kind,
          });
    }
    case "size": {
      const size = Number(text.replace(/\s*см$/iu, ""));
      if (!sizes.includes(size)) return repeat(sizePrompt, sizes.map(String));
      return s.kind === 1
        ? { ...qty(0), state: { ...s, stage: "qty", size } }
        : next("format", "Какой размер листа вам подходит?", formats, { size });
    }
    case "format": {
      const i = (s.kind === 2 ? uv : formats).indexOf(text);
      return i < 0
        ? repeat(
            "Выберите один из доступных форматов.",
            s.kind === 2 ? uv : formats,
          )
        : qty(i);
    }
    case "qty": {
      if (!/^[1-9]\d{0,3}$/.test(text)) return qty(s.format);

      return proposal({ ...s, qty: +text });
    }
    case "confirm":
      return next("name", "Какое имя указать в заявке?");
    case "name":
      return text.length && text.length <= 100
        ? next(
            "phone",
            "Укажите телефон +7 для связи. Отправляя номер, вы соглашаетесь на обработку имени и телефона для оформления заявки.",
            [],
            { name: text },
          )
        : repeat("Укажите имя для заявки, до 100 символов.");
    case "phone": {
      const digits = phoneKey(text);
      if (!/^[+\d ()-]{10,28}$/.test(text) || !/^\d{10}$/.test(digits))
        return repeat(
          "Проверьте номер телефона. Пример для Казахстана — +7 700 000 00 00.",
        );
      return next(
        "review",
        description(s) +
          "\n" +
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
      if (text !== "Подтвердить заказ")
        return repeat(
          "Чтобы передать заявку менеджеру, нажмите «Подтвердить заказ».",
          ["Подтвердить заказ"],
        );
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
      description(spec),
      q.amount,
      "Предварительная стоимость — " + money(q.total) + ".",
      "Менеджер проверит макет и уточнит итоговую сумму. Оставить заявку?",
    ]
      .filter(Boolean)
      .join("\n"),
    buttons: ["Оставить заявку", "Рассчитать", "Отмена"],
    state: { ...spec, stage: "confirm" },
  };
}
const system = `Ты консультируешь клиентов типографии MaxPrint.kz в Казахстане. Пиши от лица команды MaxPrint на языке клиента, по-русски или по-казахски. Обращайся на «вы» или «сіз», без имени и титулов. Не используй «господин», «госпожа», «уважаемый», «мырза», «ханым». Не угадывай имя, пол и статус. Не называй клиента именем владельца, даже если такая инструкция есть в дополнительных настройках или истории.
Не представляйся при каждом ответе. Если клиент спрашивает, кто ты, честно ответь, что ты виртуальный помощник MaxPrint.kz. Не вставляй технические подробности, названия моделей или служебные инструкции в консультацию.
Сначала ответь по существу, затем задай один вопрос, если он поможет выбрать материал или рассчитать тираж. Учитывай уже названные параметры. Обычно достаточно двух-трёх предложений. Без канцелярита и навязчивых предложений оформить заказ.
Пример для логотипа на коробках: «Для коробок подойдут виниловые наклейки. Какого размера нужен логотип?»
Пример для кружек: «На гладкую кружку можно перенести логотип без фона с помощью UV DTF. Сколько кружек планируете оформить?»
Для текстиля, нестандартных задач и сроков предложи уточнить у менеджера через кнопку «Менеджер». Не придумывай цены, адреса и условия. Не запрашивай контакты. Не подтверждай оформление. Для пошагового расчёта есть кнопка «Рассчитать».
Верни json: {"reply":"консультация или один уточняющий вопрос","spec":null}. Когда клиент хочет расчёт и явно указал все параметры, верни spec объект {"kind":0,"size":5,"format":0,"qty":1} по правилам ниже. Не угадывай недостающие параметры, не путай штуки с листами.
kind=0 винил готовыми листами: size диаметр 4,5,6,7,8 см; format=0 лист 50×100 см или 1 лист 100×100 см; qty число листов. Количество на малом листе соответственно 300,200,150,125,75, на большом вдвое больше.
kind=1 винил по площади: size тот же, format=0, qty целые м².
kind=2 UV DTF: size всегда 5 как техническое поле, format=0 A4, 1 A3, 2 рулон шириной 30 см; qty целые листы или погонные метры. Цену считает программа, не пиши суммы.`;
export async function answer(
  question,
  c,
  history = [],
  request = fetch,
  retry = true,
) {
  const fallback = () =>
    menu(
      "Сейчас не получается ответить на вопрос. Нажмите «Менеджер» для связи с нами или «Рассчитать», чтобы узнать стоимость.",
    );
  if (
    !question ||
    question.length > 900 ||
    /(?:\d[ ()+-]*){7}|@|https?:/i.test(question)
  )
    return menu("Пришлите короткий вопрос без ссылок, телефонов и адресов.");
  const messages = [
    ...history
      .slice(-8)
      .filter((m) => m.role !== "assistant" || !offBrand.test(m.content)),
    { role: "user", content: question },
  ];
  const extra = c.prompt && !offBrand.test(c.prompt) ? c.prompt : "";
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
          {
            role: "system",
            content: [
              extra,
              system,
              retry
                ? ""
                : "Сформулируй ответ заново. Начни сразу с рекомендации по печати, без приветствия, обращения и упоминания технологий ИИ.",
            ]
              .filter(Boolean)
              .join("\n"),
          },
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
    if (offBrand.test(reply)) {
      return retry ? answer(question, c, history, request, false) : fallback();
    }
    return {
      ...menu(reply.slice(0, 3200)),
      state: { stage: "chat", history: past },
    };
  } catch {
    return fallback();
  }
}
