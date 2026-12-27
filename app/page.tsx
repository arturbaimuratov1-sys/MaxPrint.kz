"use client";
import { useState } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Phone,
  UserRound,
  Menu,
  X,
  Check,
  ScanLine,
  Droplets,
  Printer,
  ChevronDown,
  Calculator,
} from "lucide-react";
import { Logo, WhatsApp, Modal, post, Product, Contact } from "./shared";
import {
  blank,
  Order,
  money,
  tel,
  wa,
  kinds,
  tariffs,
  quote,
} from "../lib/price";
import Stage from "./stage";
const prices = ["от 4 000 ₸ / лист", "от 4 000 ₸ / м²", "от 3 500 ₸ / лист"];
const steps = [
  [
    "Выберите формат",
    "Укажите размер и тираж в калькуляторе. Для нестандартного размера напишите нам в WhatsApp.",
  ],
  [
    "Отправьте макет",
    "Оставьте ссылку в заявке или пришлите файл в WhatsApp вместе с номером заявки.",
  ],
  [
    "Согласуйте печать",
    "Менеджер проверит макет, уточнит итоговую стоимость, сроки и способ получения.",
  ],
];
export default function Home() {
  const [menu, setMenu] = useState(false),
    [order, set] = useState<Order | null>(null),
    [sent, done] = useState(0),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const open = (kind = 0) => {
    set({ ...blank, kind });
    done(0);
    fail("");
  };
  const change = (patch: Partial<Order>) => set((o) => o && { ...o, ...patch });
  return (
    <main>
      <header className="top wrap">
        <Logo />
        <nav className={menu ? "opened" : ""} onClick={() => setMenu(false)}>
          <a href="#services">Услуги и цены</a>
          <a href="#steps">Как заказать</a>
          <a href="#contacts">Контакты</a>
        </nav>
        <div className="topActions">
          <a className="tel" href="tel:+77475145805" aria-label={tel}>
            <Phone size={17} />
            <span>{tel}</span>
          </a>
          <a className="btn dark" href="/crm">
            <UserRound size={18} />
            Войти в CRM
          </a>
          <button
            className="hamb"
            aria-expanded={menu}
            aria-label="Меню"
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <section className="hero">
        <div className="wrap heroGrid">
          <div className="copy">
            <div className="eyebrow">
              <i />
              Полиграфический центр
            </div>
            <h1>
              Печать наклеек
              <br />
              <span>
                на заказ
                <svg viewBox="0 0 65 65" fill="none" aria-hidden>
                  <path
                    d="M7 34Q13 17 15 5M22 44Q37 27 46 22M29 59L58 54"
                    stroke="currentColor"
                    strokeWidth="7"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>
            <p>
              Виниловые и UV DTF наклейки для бизнеса, упаковки и личных
              проектов. Печатаем по вашему макету.
            </p>
            <div className="actions">
              <button className="btn red" onClick={() => open()}>
                Рассчитать стоимость
                <ArrowUpRight size={22} />
              </button>
              <a
                href={wa}
                target="_blank"
                rel="noreferrer"
                className="btn secondary"
              >
                <WhatsApp />
                WhatsApp
              </a>
            </div>
          </div>
          <Stage />
          <div className="features">
            <span>
              <ScanLine />
              Любая форма
            </span>
            <span>
              <Droplets />
              Влагостойкость
            </span>
            <span>
              <Printer />
              Яркая печать
            </span>
          </div>
        </div>
      </section>
      <section id="services" className="wrap blockSection">
        <div className="heading">
          <h2>Услуги и цены</h2>
          <button className="lightLink" onClick={() => open()}>
            <Calculator size={19} />
            Калькулятор
          </button>
        </div>
        <div className="products">
          {kinds.map((k, i) => (
            <article key={k}>
              <button onClick={() => open(i)}>
                <img src={"/product" + i + ".webp"} alt="" />
                <div>
                  <span>
                    <b>{k}</b>
                    <small>{prices[i]}</small>
                  </span>
                  <i>
                    <ArrowUpRight />
                  </i>
                </div>
              </button>
              <details>
                <summary>
                  Все цены <ChevronDown size={17} />
                </summary>
                {i === 0 ? (
                  <>
                    <p>
                      Лист 50 × 100 см — 4 000 ₸<br />
                      Лист 100 × 100 см — 6 000 ₸
                    </p>
                    <p>
                      Диаметр от 4 до 8 см. Выберите размер в калькуляторе,
                      чтобы узнать тираж.
                    </p>
                  </>
                ) : (
                  <>
                    {i === 2 && (
                      <p>
                        А4 — 3 500 ₸ · А3 — 5 000 ₸<br />
                        Ширина рулона 30 см
                      </p>
                    )}
                    {tariffs[i - 1].map(([n, price]) => (
                      <p key={n}>
                        От {n} {i === 1 ? "м²" : "пог. м"} — {money(price)}/
                        {i === 1 ? "м²" : "м"}
                      </p>
                    ))}
                  </>
                )}
              </details>
            </article>
          ))}
        </div>
      </section>
      <section id="steps" className="wrap blockSection">
        <h2>Как заказать</h2>
        <div className="steps">
          {steps.map(([title, desc], i) => (
            <div key={title}>
              <strong>0{i + 1}</strong>
              <h3>{title}</h3>
              <p>{desc}</p>
            </div>
          ))}
        </div>
      </section>
      <footer id="contacts">
        <div className="wrap">
          <div>
            <h2>Обсудим ваш заказ?</h2>
            <a href="tel:+77475145805">{tel}</a>
          </div>
          <a className="btn red" href={wa}>
            <WhatsApp />
            Написать в WhatsApp
          </a>
        </div>
        <div className="wrap bottom">
          <Logo />
          <a href="/crm">Войти в CRM ↗</a>
        </div>
      </footer>
      {order && (
        <Modal
          close={() => {
            if (!busy) set(null);
          }}
          title={sent ? "Заявка №" + sent + " принята" : "Расчёт стоимости"}
        >
          {sent ? (
            <div className="success">
              <Check />
              <p>
                {quote(order).label} · {money(quote(order).total)}
              </p>
              <p>
                Менеджер свяжется с вами по указанному номеру. Макет можно
                отправить в WhatsApp.
              </p>
              <a
                className="btn red"
                href={
                  wa +
                  "?text=" +
                  encodeURIComponent("Здравствуйте! Макет для заявки №" + sent)
                }
              >
                <WhatsApp />
                Отправить макет
              </a>
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                wait(true);
                fail("");
                try {
                  done((await post("request", order)).id);
                } catch (e) {
                  fail((e as Error).message);
                } finally {
                  wait(false);
                }
              }}
            >
              <Product order={order} change={change} />
              <p className="hint">
                Предварительный расчёт. Тираж зависит от формы наклеек. Итоговую
                цену подтвердит менеджер.
              </p>
              <Contact order={order} change={change} />
              {error && (
                <div className="error" role="alert">
                  {error}
                </div>
              )}
              <button className="btn red" disabled={busy}>
                {busy ? "Сохраняем…" : "Оставить заявку"}
                <ArrowRight size={20} />
              </button>
              <small>
                Отправляя заявку, вы соглашаетесь на обработку имени и телефона
                для связи по заказу.
              </small>
            </form>
          )}
        </Modal>
      )}
    </main>
  );
}
