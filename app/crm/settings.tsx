import { useState, useEffect } from "react";
import { Modal } from "../shared";
import { Bot, Sparkles } from "lucide-react";
import type { publicConfig } from "../../lib/bot-config";
export default function Settings({ close }: { close: () => void }) {
  const [data, set] = useState<ReturnType<typeof publicConfig>>(),
    [msg, say] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    fetch("/api?bot")
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(set)
      .catch(() => say("Обновите страницу и войдите снова."));
  }, []);
  return (
    <Modal title="Telegram и ИИ" close={close}>
      {data && (
        <form
          className="settings"
          autoComplete="off"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              v = new FormData(form);
            const values = {
              ...Object.fromEntries(v),
              enabled: v.has("enabled"),
              ai: v.has("ai"),
              clearKey: v.has("clearKey"),
              clearToken: v.has("clearToken"),
            };
            wait(true);
            say("");
            try {
              const r = await fetch("/api", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "bot", values }),
              });
              const result = await r.json();
              if (!r.ok) {
                say(result.error);
                return;
              }
              set(result);
              form
                .querySelectorAll<HTMLInputElement>("input[type=password]")
                .forEach((el) => (el.value = ""));
              form
                .querySelectorAll<HTMLInputElement>("[name^=clear]")
                .forEach((el) => (el.checked = false));
              say("Настройки сохранены.");
            } catch {
              say("Ошибка подключения.");
            } finally {
              wait(false);
            }
          }}
        >
          <small>{data.state} · Статус при открытии</small>
          <label className="toggle">
            <Bot />
            Telegram-бот
            <input
              name="enabled"
              type="checkbox"
              defaultChecked={data.enabled}
            />
          </label>
          <label>
            Токен от BotFather
            <input
              name="token"
              type="password"
              autoComplete="new-password"
              placeholder={
                data.hasToken
                  ? "Сохранён · оставьте пустым для сохранения"
                  : "Вставьте токен"
              }
            />
          </label>
          {data.hasToken && (
            <label className="toggle">
              Удалить токен
              <input type="checkbox" name="clearToken" />
            </label>
          )}
          <label>
            Приветствие
            <textarea
              required
              name="hello"
              maxLength={500}
              defaultValue={data.hello}
            />
          </label>
          <label className="toggle">
            <Sparkles />
            ИИ-консультант
            <input name="ai" type="checkbox" defaultChecked={data.ai} />
          </label>
          <small>
            Текст вопроса после команды /ask передаётся в OpenAI. Запросы
            оплачиваются с вашего API-аккаунта.
          </small>
          <label>
            Ключ OpenAI API
            <input
              name="key"
              type="password"
              autoComplete="new-password"
              placeholder={data.hasKey ? "Ключ сохранён" : "sk-…"}
            />
          </label>
          {data.hasKey && (
            <label className="toggle">
              Удалить ключ
              <input type="checkbox" name="clearKey" />
            </label>
          )}
          <label>
            Модель
            <input required name="model" defaultValue={data.model} />
          </label>
          <label>
            Инструкция для ИИ
            <textarea
              name="prompt"
              maxLength={1500}
              defaultValue={data.prompt}
            />
          </label>
          <button disabled={busy} className="btn red">
            Сохранить настройки
          </button>
        </form>
      )}
      <p role="status">{msg}</p>
    </Modal>
  );
}
