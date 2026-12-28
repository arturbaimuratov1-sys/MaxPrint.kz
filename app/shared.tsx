"use client";
import { useRef, useEffect, ReactNode } from "react";
import { X, Minus, Plus } from "lucide-react";
import { Order, quote, money, kinds, sizes, uv } from "../lib/price";
export function Logo() {
  return (
    <a className="logo" href="/" aria-label="MaxPrint.kz">
      <img width={46} height={36} src="/mark.svg" alt="" />
      <span>
        MaxPrint<span>.kz</span>
      </span>
    </a>
  );
}
export function WhatsApp() {
  return (
    <svg
      aria-hidden
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
    >
      <path d="M2 22l1.43-5.24A10 10 0 1 1 7.3 20.6L2 22Z" />
      <path
        stroke="none"
        fill="currentColor"
        d="M9.3 7.1c-.2-.49-.39-.5-.76-.5-.35 0-.63.02-.95.34-.31.32-1.04 1.03-1.04 2.5 0 1.48 1.07 2.9 1.22 3.1.15.2 2.12 3.23 5.14 4.53 2.55 1.1 3.08.82 3.63.72.56-.1 1.79-.74 2.04-1.46s.25-1.3.17-1.44c-.08-.13-.29-.2-.6-.35l-2.12-1c-.27-.1-.48-.16-.69.15l-.99 1.2c-.18.2-.36.23-.67.07-1.8-.9-2.9-1.74-4.02-3.61-.16-.28 0-.43.14-.59.43-.45.98-1.04.79-1.47Z"
      />
    </svg>
  );
}
export async function post(
  action: string,
  order?: Order | Pick<Order, "id" | "version">,
  password?: string,
) {
  const res = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, order, password }),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Не удалось сохранить");
  return data;
}
export function Modal({
  close,
  title,
  children,
}: {
  close: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      data-lenis-prevent=""
    >
      <div className="sheet">
        <header>
          <h2>{title}</h2>
          <button
            type="button"
            className="icon"
            aria-label="Закрыть"
            onClick={close}
          >
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
type Editor = { order: Order; change: (patch: Partial<Order>) => void };
export function Product({ order: o, change }: Editor) {
  const { kind, size, format, qty } = o,
    result = quote({ ...o, qty: qty || 1 });
  const measurement =
    kind === 1 ? "м²" : kind === 2 && format === 2 ? "пог. м" : "листов";
  return (
    <>
      <label>
        Вид печати
        <select
          value={kind}
          onChange={(e) => change({ kind: +e.target.value, format: 0, qty: 1 })}
        >
          {kinds.map((k, i) => (
            <option key={k} value={i}>
              {i < 2 ? "Винил · " : ""}
              {k}
            </option>
          ))}
        </select>
      </label>
      <div className="fieldrow">
        {kind !== 2 && (
          <label>
            Размер наклейки
            <select
              value={size}
              onChange={(e) => change({ size: +e.target.value })}
            >
              {sizes.map((n) => (
                <option key={n} value={n}>
                  {n} см
                </option>
              ))}
            </select>
          </label>
        )}
        {kind !== 1 && (
          <label>
            Формат
            <select
              value={format}
              onChange={(e) => change({ format: +e.target.value })}
            >
              {(kind === 0 ? ["50 × 100 см", "100 × 100 см"] : uv).map(
                (k, i) => (
                  <option key={k} value={i}>
                    {k}
                  </option>
                ),
              )}
            </select>
          </label>
        )}
      </div>
      <div className="step">
        <span>Количество, {measurement}</span>
        <div>
          <button
            type="button"
            disabled={qty <= 1}
            onClick={() => change({ qty: qty - 1 })}
            aria-label="Уменьшить"
          >
            <Minus size={17} />
          </button>
          <input
            required
            type="number"
            min="1"
            max="9999"
            value={qty || ""}
            aria-label="Количество"
            onChange={(e) =>
              change({
                qty: Math.max(0, Math.min(9999, Math.trunc(+e.target.value))),
              })
            }
          />
          <button
            type="button"
            disabled={qty >= 9999}
            onClick={() => change({ qty: qty + 1 })}
            aria-label="Увеличить"
          >
            <Plus size={17} />
          </button>
        </div>
      </div>
      <div className="sum">
        <div>
          Стоимость
          <small>
            {qty
              ? [result.amount, money(result.unit) + " × " + qty]
                  .filter(Boolean)
                  .join(" · ")
              : "Введите количество"}
          </small>
        </div>
        <b>{qty ? money(result.total) : "—"}</b>
      </div>
    </>
  );
}
export function Contact({ order: o, change }: Editor) {
  return (
    <>
      <div className="fieldrow">
        <label>
          Имя
          <input
            required
            maxLength={100}
            autoComplete="name"
            placeholder="Имя"
            value={o.name}
            onChange={(e) => change({ name: e.target.value })}
          />
        </label>
        <label>
          Телефон
          <input
            type="tel"
            autoComplete="tel"
            required
            maxLength={28}
            placeholder="+7 700 000 00 00"
            value={o.phone}
            onChange={(e) => change({ phone: e.target.value })}
          />
        </label>
      </div>
      <label>
        Комментарий
        <textarea
          maxLength={1500}
          placeholder="Размер, форма, ссылка на макет"
          value={o.comment}
          onChange={(e) => change({ comment: e.target.value })}
        />
      </label>
    </>
  );
}
