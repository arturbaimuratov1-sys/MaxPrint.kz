import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { kinds, money, Order, quote, statuses } from "../../lib/price";
import { Modal } from "../shared";

export const value = (o: Order) => o.price ?? quote(o).total;
export const sum = (orders: Order[], key: (o: Order) => number) =>
  orders.filter((o) => o.status !== 5).reduce((n, o) => n + key(o), 0);
const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Almaty" });
export const localDay = (date: Date) => calendar.format(date);
export function shiftDay(day: string, offset: number) {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}
const periods = [
  "Сегодня",
  "7 дней",
  "30 дней",
  "Этот месяц",
  "Прошлый месяц",
  "Всё время",
];
const storageKey = "maxprint.preferences";
export const defaults = { period: 2, days: 1 };
type Prefs = typeof defaults;
export function readPreferences() {
  try {
    const p = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (
      Number.isInteger(p?.period) &&
      periods[p.period] &&
      [0, 1, 2, 3, 7].includes(p.days)
    )
      return p as Prefs;
  } catch {}
  return defaults;
}
function periodOptions() {
  return periods.map((label, i) => (
    <option key={label} value={i}>
      {label}
    </option>
  ));
}
export function Preferences({
  prefs,
  save,
  close,
}: {
  prefs: Prefs;
  save: (p: Prefs) => void;
  close: () => void;
}) {
  const [draft, set] = useState(prefs);
  const [error, fail] = useState(false);
  return (
    <Modal title="Настройки" close={close}>
      <form
        className="reportSettings"
        onSubmit={(e) => {
          e.preventDefault();
          try {
            localStorage.setItem(storageKey, JSON.stringify(draft));
          } catch {
            fail(true);
            return;
          }
          save(draft);
          close();
        }}
      >
        <label>
          Период при открытии аналитики
          <select
            value={draft.period}
            onChange={(e) => set({ ...draft, period: Number(e.target.value) })}
          >
            {periodOptions()}
          </select>
        </label>
        <label>
          Подсвечивать сроки выдачи
          <select
            value={draft.days}
            onChange={(e) => set({ ...draft, days: Number(e.target.value) })}
          >
            {[0, 1, 2, 3, 7].map((n) => (
              <option key={n} value={n}>
                {n === 0
                  ? "В день выдачи"
                  : "За " +
                    n +
                    (n === 1 ? " день" : n === 7 ? " дней" : " дня")}
              </option>
            ))}
          </select>
        </label>
        <p>
          Настройки сохраняются в этом браузере. Даты указаны по времени Алматы.
        </p>
        {error && <p role="alert">Браузер заблокировал сохранение настроек.</p>}
        <button className="btn red">Сохранить</button>
      </form>
    </Modal>
  );
}
function range(period: number, today: string) {
  const month = today.slice(0, 8) + "01";
  if (period === 4) {
    const end = shiftDay(month, -1);
    return [end.slice(0, 8) + "01", end];
  }
  return [
    periods.length - 1 === period
      ? ""
      : period === 3
        ? month
        : shiftDay(today, [0, -6, -29][period]),
    today,
  ];
}
function groups(rows: Order[], name: (o: Order) => string) {
  const map = new Map<string, Order[]>();
  for (const o of rows) {
    const label = name(o);
    if (!map.has(label)) map.set(label, []);
    map.get(label)!.push(o);
  }
  return [...map].sort((a, b) => sum(b[1], value) - sum(a[1], value));
}
const shortDate = (day: string) => day.split("-").reverse().join(".");
export function Analytics({
  orders,
  open,
  today,
  soon,
  initialPeriod,
}: {
  orders: Order[];
  open: (o: Order) => void;
  today: string;
  soon: string;
  initialPeriod: number;
}) {
  const [period, setPeriod] = useState(initialPeriod);
  const [selection, select] = useState<{
    title: string;
    ids: Set<number>;
  } | null>(null);
  function show(title: string, rows: Order[]) {
    select({ title, ids: new Set(rows.map((o) => o.id)) });
  }
  const [start, end] = range(period, today);
  const all = orders.filter((o) => {
    const date = localDay(new Date(o.created));
    return date >= start && date <= end;
  });
  const rows = all.filter((o) => o.status !== 5);
  const total = sum(rows, value);
  const paid = sum(rows, (o) => o.paid);
  const unpaid = rows.filter((o) => o.paid < value(o));
  const pending = orders
    .filter((o) => o.status < 4 && o.deadline && o.deadline <= soon)
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  const attention = [
    { label: "Просрочены", items: pending.filter((o) => o.deadline < today) },
    {
      label:
        soon === today
          ? "Выдать сегодня"
          : "Выдать до " + shortDate(soon) + " включительно",
      items: pending.filter((o) => o.deadline >= today),
    },
    {
      label: "Выданы с долгом",
      items: orders.filter((o) => o.status === 4 && o.paid < value(o)),
    },
  ];
  function breakdown(
    title: string,
    items: [string, Order[]][],
    byCount = false,
  ) {
    return (
      <div className="reportPanel">
        <h3>{title}</h3>
        {items.map(([name, list]) => {
          const amount = sum(list, value);
          const share = byCount
            ? list.length / all.length
            : total
              ? amount / total
              : 0;
          return (
            <button key={name} onClick={() => show(name, list)}>
              <span>
                {name} <small>· {list.length} шт.</small>
              </span>
              <b>{byCount ? Math.round(share * 100) + "%" : money(amount)}</b>
              <i>
                <i style={{ width: share * 100 + "%" }} />
              </i>
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <div className="report">
      <h3>Требуют внимания · за всё время</h3>
      <div className="attention">
        {attention.map(({ label, items }) => (
          <button
            key={label}
            disabled={!items.length}
            onClick={() => show(label, items)}
          >
            {label} <b>{items.length}</b>
            <ChevronRight size={16} />
          </button>
        ))}
      </div>
      <div className="reportRange">
        <div>
          <h3>Заказы по дате создания</h3>
          <p>
            {start ? shortDate(start) + " – " + shortDate(end) : "За всё время"}{" "}
            · Алматы
          </p>
        </div>
        <select
          aria-label="Период отчёта"
          value={period}
          onChange={(e) => setPeriod(Number(e.target.value))}
        >
          {periodOptions()}
        </select>
      </div>
      {!all.length ? (
        <div className="reportPanel">
          За этот период заказов нет. Выберите другой период.
        </div>
      ) : (
        <>
          <div className="reportMetrics">
            {[
              { label: "Заказы без отмен", amount: rows.length, list: rows },
              { label: "Сумма заказов", amount: money(total), list: rows },
              {
                label: "Внесено",
                amount: money(paid),
                list: rows.filter((o) => o.paid > 0),
              },
              { label: "К доплате", amount: money(total - paid), list: unpaid },
            ].map(({ label, amount, list }) => (
              <button
                key={label}
                disabled={!list.length}
                onClick={() => show(label, list)}
              >
                {label}
                <strong>{amount}</strong>
              </button>
            ))}
          </div>
          <p>
            Средний чек{" "}
            <b>{rows.length ? money(Math.round(total / rows.length)) : "—"}</b>{" "}
            · Суммы учитывают текущие оплаты по выбранным заказам без отмен.
          </p>
          <div className="reportGrid">
            {rows.length > 0 &&
              breakdown(
                "По виду печати",
                groups(rows, (o) => kinds[o.kind]),
              )}
            {rows.length > 0 &&
              breakdown(
                "По источнику",
                groups(rows, (o) => o.source || "Без источника"),
              )}
            {breakdown(
              "Статусы всех заявок",
              groups(all, (o) => statuses[o.status]),
              true,
            )}
          </div>
        </>
      )}
      {selection && (
        <Modal title={selection.title} close={() => select(null)}>
          <div className="reportList">
            {orders
              .filter((o) => selection.ids.has(o.id))
              .sort((a, b) =>
                (a.deadline || "9999").localeCompare(b.deadline || "9999"),
              )
              .map((o) => (
                <button
                  key={o.id}
                  onClick={() => {
                    select(null);
                    open(o);
                  }}
                >
                  <span>
                    №{o.id} · {o.name}
                    <small>
                      {statuses[o.status]} ·{" "}
                      {o.deadline ? shortDate(o.deadline) : "Без срока"}
                    </small>
                  </span>
                  <span>
                    {money(value(o))}
                    {o.status !== 5 && (
                      <small>Остаток {money(value(o) - o.paid)}</small>
                    )}
                  </span>
                  <ChevronRight size={16} />
                </button>
              ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
