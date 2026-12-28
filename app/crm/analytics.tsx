import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { kinds, money, Order, quote, statuses } from "../../lib/price";
import { Modal } from "../shared";
import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { Plus, Pencil, ArrowUpRight } from "lucide-react";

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
  ledger,
  reload,
  orders,
  open,
  today,
  soon,
  initialPeriod,
}: {
  orders: Order[];
  ledger: Ledger;
  reload: () => Promise<void>;
  open: (o: Order) => void;
  today: string;
  soon: string;
  initialPeriod: number;
}) {
  const [period, setPeriod] = useState(initialPeriod);
  const [section, setSection] = useState("Заказы");
  const [custom, setCustom] = useState([shiftDay(today, -29), today]);
  const [selection, select] = useState<{
    title: string;
    ids: Set<number>;
  } | null>(null);
  function show(title: string, rows: Order[]) {
    select({ title, ids: new Set(rows.map((o) => o.id)) });
  }
  const [start, end] = period === -1 ? custom : range(period, today);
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
      {section === "Заказы" && (
        <>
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
        </>
      )}
      <div className="reportRange">
        <div className="dashTabs">
          {["Заказы", "Финансы", "Клиенты"].map((t) => (
            <button
              key={t}
              aria-pressed={section === t}
              onClick={() => setSection(t)}
            >
              {t}
            </button>
          ))}
        </div>
        <select
          aria-label="Период отчёта"
          value={period}
          onChange={(e) => setPeriod(Number(e.target.value))}
        >
          {periodOptions()}
          <option value="-1">Свой период</option>
        </select>
      </div>
      {period === -1 && (
        <div className="dashDates">
          {custom.map((d, i) => (
            <label key={i}>
              {i ? "До" : "С"}
              <input
                type="date"
                min={i ? start : "2000-01-01"}
                max={i ? today : end}
                value={d}
                onChange={(e) => {
                  if (e.target.value && e.target.validity.valid)
                    setCustom(
                      i ? [start, e.target.value] : [e.target.value, end],
                    );
                }}
              />
            </label>
          ))}
        </div>
      )}
      <p>
        {section === "Финансы"
          ? "По дате записи оплаты и дате расхода"
          : "По дате создания заказа"}{" "}
        · {start ? shortDate(start) + " – " + shortDate(end) : "За всё время"} ·
        Алматы
      </p>
      {section === "Финансы" ? (
        <Finance key={start + end} {...{ ledger, reload, start, end, today, orders, open }} />
      ) : section === "Клиенты" ? (
        <Customers {...{ orders, rows, start, end, show }} />
      ) : !all.length ? (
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
          <Trend
            title="Динамика заказов"
            start={start}
            end={end}
            series={["Заказы", "Отмены"]}
            entries={all.map((o) => ({
              day: localDay(new Date(o.created)),
              column: o.status === 5 ? 1 : 0,
              amount: 1,
            }))}
          />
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

type Expense = {
  id: string;
  day: string;
  amount: number;
  category: string;
  note: string;
  version: number;
};
export type Ledger = {
  expenses: Expense[];
  payments: { orderId: number; recorded: string; amount: number }[];
};
type WindowDates = { start: string; end: string };
type Entry = { day: string; column: number; amount: number };
function Trend({
  title,
  start,
  end,
  series,
  entries,
  cash = false,
}: WindowDates & {
  title: string;
  series: string[];
  entries: Entry[];
  cash?: boolean;
}) {
  if (!entries.length) return null;
  const first =
    start || entries.reduce((day, e) => (day < e.day ? day : e.day), end);
  const days = (Date.parse(end) - Date.parse(first)) / 86400000;
  const size = days > 730 ? 4 : days > 62 ? 7 : 10;
  const buckets = new Map<string, number[]>();
  for (let d = first; d <= end;) {
    buckets.set(
      d.slice(0, size),
      series.map(() => 0),
    );
    if (size === 10) d = shiftDay(d, 1);
    else if (size === 7)
      d = shiftDay(d.slice(0, 8) + "01", 32).slice(0, 8) + "01";
    else d = String(Number(d.slice(0, 4)) + 1) + "-01-01";
  }
  for (const e of entries) {
    const bucket = buckets.get(e.day.slice(0, size));
    if (bucket) bucket[e.column] += e.amount;
  }
  const data = [...buckets].map(([day, values]) => ({
    date: shortDate(day),
    ...values,
  }));
  return (
    <div className="reportPanel">
      <h3>{title}</h3>
      <div className="chartFrame">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 12, right: 8, bottom: 0, left: 0 }}
          >
            <CartesianGrid vertical={false} stroke="#eeeef1" />
            <XAxis
              dataKey="date"
              axisLine={false}
              tickLine={false}
              minTickGap={20}
              tick={{ fontSize: 11 }}
              tickFormatter={(v) => (size === 10 ? v.slice(0, 5) : v)}
            />
            <YAxis
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              width={48}
              tick={{ fontSize: 11 }}
              tickFormatter={(n) =>
                n.toLocaleString("ru-RU", { notation: "compact" })
              }
            />
            <Tooltip
              cursor={{ fill: "#f6f6f8" }}
              formatter={(v) => (cash ? money(Number(v)) : String(v))}
            />
            <Legend iconType="circle" iconSize={8} />
            {series.map((name, i) => (
              <Bar
                key={name}
                name={name}
                dataKey={String(i)}
                fill={["#24252d", "#e31526", "#df9823"][i]}
                radius={[4, 4, 0, 0]}
                maxBarSize={40}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
function Metrics({ items }: { items: [string, string | number][] }) {
  return (
    <div className="reportMetrics">
      {items.map(([label, num]) => (
        <div className="dashMetric" key={label}>
          {label}
          <strong>{num}</strong>
        </div>
      ))}
    </div>
  );
}
function Customers({
  orders,
  rows,
  start,
  end,
  show,
}: WindowDates & {
  orders: Order[];
  rows: Order[];
  show: (title: string, rows: Order[]) => void;
}) {
  const first = new Map<string, string>();
  for (const o of orders) {
    if (o.status === 5) continue;
    const date = localDay(new Date(o.created));
    if (date < (first.get(o.phone) ?? "9999")) first.set(o.phone, date);
  }
  const clients = groups(rows, (o) => o.phone);
  if (!clients.length)
    return (
      <div className="reportPanel">
        За период нет клиентов с заказами без отмен.
      </div>
    );
  const fresh = clients.filter(([phone]) => first.get(phone)! >= start).length;
  const repeated = clients.filter(
    ([phone, list]) => list.length > 1 || first.get(phone)! < start,
  ).length;
  return (
    <>
      <Metrics
        items={[
          ["Клиентов", clients.length],
          ["Новые", fresh],
          ["Вернулись из прошлых периодов", clients.length - fresh],
          ["С повторным заказом", repeated],
        ]}
      />
      <p>
        Клиенты объединены по телефону. Новый клиент с двумя заказами также
        входит в число повторных. Отмены исключены.
      </p>
      <Trend
        title="Клиенты по дате первого заказа в периоде"
        start={start}
        end={end}
        series={["Новые", "Вернувшиеся"]}
        entries={clients.map(([phone, list]) => ({
          day: localDay(new Date(list.map((o) => o.created).sort()[0])),
          column: first.get(phone)! < start ? 1 : 0,
          amount: 1,
        }))}
      />
      <div className="reportPanel">
        <h3>Клиенты по сумме заказов</h3>
        <div className="ledgerRows">
          {clients.map(([phone, list]) => (
            <button key={phone} onClick={() => show(list[0].name, list)}>
              <span>
                {list[0].name}
                <small>
                  {phone} · Заказов {list.length}
                </small>
              </span>
              <span>
                {money(sum(list, value))}
                <small>
                  К доплате {money(sum(list, (o) => value(o) - o.paid))}
                </small>
              </span>
              <ArrowUpRight size={16} />
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
const categories = [
  "Материалы",
  "Краска и расходники",
  "Доставка",
  "Оплата труда",
  "Аренда",
  "Реклама",
  "Обслуживание техники",
  "Прочее",
];
function ExpenseForm({
  expense,
  today,
  close,
  reload,
}: {
  expense: Expense;
  today: string;
  close: () => void;
  reload: () => Promise<void>;
}) {
  const [draft, set] = useState(expense);
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  async function save(item: Expense) {
    if (busy) return;
    wait(true);
    try {
      const response = await fetch("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "expense", expense: item }),
      });
      if (!response.ok) throw Error((await response.json()).error);
      await reload();
      close();
    } catch (e) {
      fail(e instanceof Error ? e.message : "Ошибка записи");
      wait(false);
    }
  }
  return (
    <Modal
      close={close}
      title={expense.version ? "Изменить расход" : "Новый расход"}
    >
      <form
        className="reportSettings"
        onSubmit={(e) => {
          e.preventDefault();
          save(draft);
        }}
      >
        <label>
          Сумма, ₸
          <input
            required
            type="number"
            min={1}
            max={999999999}
            value={draft.amount || ""}
            onChange={(e) => set({ ...draft, amount: Number(e.target.value) })}
          />
        </label>
        <label>
          Дата расхода
          <input
            required
            type="date"
            min="2000-01-01"
            max={today}
            value={draft.day}
            onChange={(e) => set({ ...draft, day: e.target.value })}
          />
        </label>
        <label>
          Категория
          <select
            value={draft.category}
            onChange={(e) => set({ ...draft, category: e.target.value })}
          >
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Комментарий
          <input
            maxLength={300}
            value={draft.note}
            onChange={(e) => set({ ...draft, note: e.target.value })}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="btn red">
          Сохранить расход
        </button>
        {!!expense.version && !!expense.amount && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (confirm("Обнулить расход? Запись останется в журнале."))
                save({ ...expense, amount: 0 });
            }}
          >
            Обнулить расход
          </button>
        )}
      </form>
    </Modal>
  );
}

function Finance({
  ledger,
  reload,
  orders,
  start,
  end,
  today,
  open,
}: WindowDates & {
  ledger: Ledger;
  reload: () => Promise<void>;
  orders: Order[];
  today: string;
  open: (o: Order) => void;
}) {
  const [draft, edit] = useState<Expense | null>(null);
  const [filter, choose] = useState("");
  const inRange = (row: { day: string }) => row.day >= start && row.day <= end;
  const expenses = ledger.expenses.filter(inRange);
  const payments = ledger.payments
    .map((p) => ({ ...p, day: localDay(new Date(p.recorded)) }))
    .filter(inRange);
  const total = (items: { amount: number }[]) =>
    items.reduce((n, i) => n + i.amount, 0);
  const legacy =
    total(orders.map((o) => ({ amount: o.paid }))) - total(ledger.payments);
  const incoming = total(payments.filter((p) => p.amount > 0));
  const reductions = -total(payments.filter((p) => p.amount < 0));
  const spent = total(expenses);
  const byId = new Map(orders.map((o) => [o.id, o]));
  const costs = new Map<string, number>();
  for (const e of expenses)
    if (e.amount)
      costs.set(e.category, (costs.get(e.category) || 0) + e.amount);
  const visible = expenses.filter((e) => !filter || filter === e.category);
  return (
    <>
      <Metrics
        items={[
          ["Поступления", money(incoming)],
          ["Уменьшение оплат", money(reductions)],
          ["Расходы", money(spent)],
          ["Чистый поток", money(incoming - reductions - spent)],
        ]}
      />
      <p>
        Из поступлений вычтены уменьшения оплат и расходы. Оплаты отменённых
        заказов учитываются до возврата. Заказы из корзины исключены.
      </p>
      {legacy > 0 && (
        <p>
          Старые оплаты без даты за всё время · {money(legacy)}. Они исключены
          из потока.
        </p>
      )}
      <Trend
        title="Движение денег, ₸"
        start={start}
        end={end}
        cash
        series={["Поступления", "Расходы", "Уменьшения"]}
        entries={[
          ...payments.map((p) => ({
            day: p.day,
            column: p.amount > 0 ? 0 : 2,
            amount: Math.abs(p.amount),
          })),
          ...expenses.map((e) => ({ ...e, column: 1 })),
        ]}
      />
      <div className="reportRange">
        <h3>Расходы</h3>
        <button
          className="btn red"
          onClick={() =>
            edit({
              id: crypto.randomUUID(),
              day: end,
              amount: 0,
              version: 0,
              category: filter || categories[0],
              note: "",
            })
          }
        >
          <Plus size={17} />
          Добавить расход
        </button>
      </div>
      <div className="financeGrid">
        <div className="reportPanel">
          <h3>По категориям</h3>
          {!spent && <p>За период нет расходов.</p>}
          {[...costs]
            .sort((a, b) => b[1] - a[1])
            .map(([name, n]) => (
              <button
                key={name}
                aria-pressed={filter === name}
                onClick={() => choose(filter === name ? "" : name)}
              >
                {name}
                <b>{money(n)}</b>
                <i>
                  <i style={{ width: (n / spent) * 100 + "%" }} />
                </i>
              </button>
            ))}
        </div>
        <div className="reportPanel">
          <h3>Журнал расходов</h3>
          {filter && (
            <button onClick={() => choose("")}>{filter} · Показать все</button>
          )}
          <div className="ledgerRows">
            {visible.map((e) => (
              <button key={e.id} onClick={() => edit(e)}>
                <span>
                  {e.category}
                  <small>
                    {shortDate(e.day)} · {e.note || "Без комментария"}
                  </small>
                </span>
                <span>{money(e.amount)}</span>
                <Pencil size={15} />
              </button>
            ))}
          </div>
          {!visible.length && <p>Нет записей за период.</p>}
        </div>
      </div>
      <div className="reportPanel">
        <h3>Журнал оплат</h3>
        {!payments.length && <p>За период нет изменений оплат.</p>}
        <div className="ledgerRows">
          {payments.map((p, i) => {
            const order = byId.get(p.orderId);
            return (
              order && (
                <button key={i} onClick={() => open(order)}>
                  <span>
                    №{order.id} · {order.name}
                    <small>
                      {shortDate(p.day)} · {statuses[order.status]}
                    </small>
                  </span>
                  <span>{money(p.amount)}</span>
                  <ArrowUpRight size={16} />
                </button>
              )
            );
          })}
        </div>
      </div>
      {draft && (
        <ExpenseForm
          expense={draft}
          reload={reload}
          today={today}
          close={() => {
            edit(null);
            choose("");
          }}
        />
      )}
    </>
  );
}
