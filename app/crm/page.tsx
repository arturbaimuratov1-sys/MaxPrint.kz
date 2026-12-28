"use client";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  ClipboardList,
  Users,
  Plus,
  LogOut,
  Search,
  RefreshCw,
  LockKeyhole,
  ChevronRight,
  Wallet,
  Printer,
  BadgeCheck,
  Inbox,
  Trash2,
  Undo2,
  ChartColumn,
  Settings,
} from "lucide-react";
import { Order, blank, statuses, money, quote } from "../../lib/price";
import { Logo, Modal, Product, Contact, post, WhatsApp } from "../shared";
import "./crm.css";
import {
  Analytics,
  type Ledger,
  Preferences,
  sum,
  value,
  localDay,
  shiftDay,
  defaults,
  readPreferences,
} from "./analytics";
const views = ["Заказы", "Клиенты", "Аналитика"];
const day = (s: string) =>
  s
    ? new Date(s).toLocaleDateString("ru-RU", {
        timeZone: "Asia/Almaty",
        day: "2-digit",
        month: "short",
      })
    : "—";
function Status({ status }: { status: number }) {
  return <span className={"status st" + status}>{statuses[status]}</span>;
}
export default function Crm() {
  const [trash, setTrash] = useState<
    (Pick<Order, "id" | "version" | "name"> & { deletedAt: string })[]
  >([]);
  const [showTrash, toggleTrash] = useState(false);
  const [orders, setOrders] = useState<Order[] | null>(),
    [pass, password] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [q, search] = useState(""),
    [status, filter] = useState(-1),
    [view, tab] = useState(0);
  const clients = view === 1;
  const [ledger, setLedger] = useState<Ledger>({ payments: [], expenses: [] });
  const [settings, configure] = useState(false);
  const [prefs, setPrefs] = useState(defaults);
  const [order, edit] = useState<Order | null>(null),
    [customer, details] = useState("");
  const change = (patch: Partial<Order>) =>
    edit((o) => o && { ...o, ...patch });
  async function load() {
    try {
      const res = await fetch("/api?session", { cache: "no-store" });
      if (res.status === 401) {
        setOrders(null);
        edit(null);
        details("");
        return;
      }
      if (!res.ok) throw Error();
      const data = await res.json();
      if (!data.orders) {
        edit(null);
        details("");
      }
      setOrders(data.orders);
      setLedger({
        payments: data.payments ?? [],
        expenses: data.expenses ?? [],
      });
      setTrash(data.trash ?? []);
      if (!data.orders) toggleTrash(false);
    } catch {
      fail("Не удалось получить заказы. Обновите страницу.");
    }
  }
  useEffect(() => {
    setPrefs(readPreferences());
    load();
  }, []);
  useEffect(() => {
    if (!orders || order) return;
    const id = setInterval(() => {
      if (!document.hidden) load();
    }, 30000);
    return () => clearInterval(id);
  }, [!!orders, !!order]);
  function reset(view = 0) {
    configure(false);
    filter(-1);
    search("");
    details("");
    tab(view);
    fail("");
  }
  async function submit(action: string) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      await post(action, order || undefined, pass);
      password("");
      edit(null);
      if (action !== "save" || view !== 2) reset();
      await load();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function moveOrder(
    item: Pick<Order, "id" | "version">,
    remove: boolean,
  ) {
    if (busy) return;
    if (
      remove &&
      !window.confirm(
        "Переместить заказ №" +
          item.id +
          " в корзину? Он исчезнет из истории клиента и расчётов. Его можно восстановить.",
      )
    )
      return;
    wait(true);
    fail("");
    try {
      await post(remove ? "delete" : "restore", {
        id: item.id,
        version: item.version,
      });
      edit(null);
      if (!remove) reset();
      toggleTrash(false);
      await load();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const message = error && (
    <div className="error" role="alert">
      {error}
    </div>
  );
  if (!orders)
    return (
      <main className="login">
        <div>
          <Logo />
          {orders === undefined ? (
            <p>{error || "Загрузка…"}</p>
          ) : (
            <>
              <h2>Вход в CRM</h2>
              <p>Рабочее пространство MaxPrint.kz</p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submit("login");
                }}
              >
                <label>
                  Пароль
                  <input
                    type="password"
                    autoComplete="current-password"
                    autoFocus
                    required
                    value={pass}
                    onChange={(e) => password(e.target.value)}
                  />
                </label>
                {message}
                <button className="btn red" disabled={busy}>
                  <LockKeyhole size={18} />
                  Войти
                </button>
              </form>
            </>
          )}
          <a href="/" className="lightLink">
            <ArrowLeft size={17} />
            На сайт
          </a>
        </div>
      </main>
    );
  const phrase = q.toLowerCase().trim(),
    matches = (o: Order) =>
      o.name.toLowerCase().includes(phrase) ||
      o.phone.includes(phrase.replace(/[ ()-]/g, "")) ||
      (!clients &&
        (String(o.id) === phrase.replace(/^№/, "") ||
          quote(o).label.toLowerCase().includes(phrase)));
  const subset = orders.filter(
    (o) => matches(o) && (status === -1 || status === o.status),
  );
  const byPhone = new Map<string, Order[]>();
  for (const o of orders) {
    if (!byPhone.has(o.phone)) byPhone.set(o.phone, []);
    byPhone.get(o.phone)!.push(o);
  }
  const list = [...byPhone.values()].filter((rows) => rows.some(matches));
  const current = byPhone.get(customer);
  const today = localDay(new Date());
  const soon = shiftDay(today, prefs.days);
  const stats = [
    {
      icon: Inbox,
      label: "Новые заявки",
      count: orders.filter((o) => o.status === 0).length,
    },
    {
      icon: Printer,
      label: "В печати",
      count: orders.filter((o) => o.status === 2).length,
    },
    {
      icon: BadgeCheck,
      label: "Готовы к выдаче",
      count: orders.filter((o) => o.status === 3).length,
    },
    {
      icon: Wallet,
      label: "Осталось получить",
      count: money(sum(orders, (o) => value(o) - o.paid)),
    },
  ];
  function open(o: Order) {
    fail("");
    edit(o);
    details("");
  }
  return (
    <main className="crm">
      <div className="bar">
        <div className="wrap">
          <Logo />
          <nav>
            {views.map((name, i) => (
              <button
                key={name}
                aria-pressed={view === i}
                onClick={() => reset(i)}
              >
                {
                  [
                    <ClipboardList key="orders" />,
                    <Users key="clients" />,
                    <ChartColumn key="report" />,
                  ][i]
                }
                {name}
              </button>
            ))}
          </nav>
          <button
            className="exit"
            aria-label="Настройки"
            title="Настройки"
            onClick={() => configure(true)}
          >
            <Settings />
          </button>
          <button onClick={() => submit("logout")}>
            <LogOut />
            Выйти
          </button>
        </div>
      </div>
      <section className="wrap">
        <div className="heading">
          <h2>{views[view]}</h2>
          <button className="btn red" onClick={() => open(blank)}>
            <Plus size={20} />
            Новый заказ
          </button>
        </div>
        {view === 2 ? (
          <>
            {!order && !showTrash && message}
            <Analytics
              ledger={ledger}
              reload={load}
              key={prefs.period}
              orders={orders}
              open={open}
              today={today}
              soon={soon}
              initialPeriod={prefs.period}
            />
          </>
        ) : (
          <>
            {!clients && (
              <div className="stats">
                {stats.map(({ icon: Symbol, label, count }) => (
                  <div key={label}>
                    <div>
                      <Symbol size={18} />
                      {label}
                    </div>
                    <strong>{count}</strong>
                  </div>
                ))}
              </div>
            )}
            <div className="board">
              <div className="tools">
                <div className="find">
                  <Search size={19} />
                  <input
                    type="search"
                    aria-label="Поиск"
                    placeholder={
                      clients ? "Имя или телефон" : "№, имя, телефон или услуга"
                    }
                    value={q}
                    onChange={(e) => search(e.target.value)}
                  />
                </div>
                {!clients && (
                  <button
                    className="trashLink"
                    title="Корзина"
                    aria-label="Корзина"
                    onClick={() => {
                      fail("");
                      toggleTrash(true);
                      load();
                    }}
                  >
                    <Trash2 size={18} />
                    <span>Корзина</span>
                    {trash.length}
                  </button>
                )}
                <button
                  className="icon"
                  aria-label="Обновить"
                  onClick={() => {
                    fail("");
                    load();
                  }}
                >
                  <RefreshCw size={18} />
                </button>
              </div>
              {!clients && (
                <div className="tabs">
                  {["Все", ...statuses].map((s, i) => (
                    <button
                      aria-pressed={status === i - 1}
                      key={s}
                      onClick={() => filter(i - 1)}
                    >
                      {s}{" "}
                      <span>
                        {i === 0
                          ? orders.length
                          : orders.filter((o) => o.status === i - 1).length}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {!order && !showTrash && message}
              {clients ? (
                list.map((rows) => (
                  <button
                    className="row client"
                    key={rows[0].phone}
                    onClick={() => details(rows[0].phone)}
                  >
                    <span>
                      {rows[0].name}
                      <small>{rows[0].phone}</small>
                    </span>
                    <span>
                      {rows.length}
                      <small>Заказов</small>
                    </span>
                    <span>
                      {money(sum(rows, value))}
                      <small>Сумма заказов</small>
                    </span>
                    <ChevronRight />
                  </button>
                ))
              ) : (
                <>
                  <div className="row columns">
                    <span>Заказ</span>
                    <span>Клиент</span>
                    <span>Печать</span>
                    <span>Статус</span>
                    <span>Срок</span>
                    <span>Сумма</span>
                  </div>
                  {subset.map((o) => (
                    <button key={o.id} className="row" onClick={() => open(o)}>
                      <span>
                        №{o.id}
                        <small>
                          {day(o.created)} · {o.source}
                        </small>
                      </span>
                      <span>
                        {o.name}
                        <small>{o.phone}</small>
                      </span>
                      <span>
                        {quote(o).label}
                        <small>{quote(o).amount}</small>
                      </span>
                      <Status status={o.status} />
                      <span>
                        {day(o.deadline)}
                        {o.deadline && o.status < 4 && o.deadline <= soon && (
                          <small className="dueFlag">
                            {o.deadline < today
                              ? "Просрочен"
                              : o.deadline === today
                                ? "Сегодня"
                                : "Скоро выдача"}
                          </small>
                        )}
                      </span>
                      <span>
                        {money(value(o))}
                        <small>
                          {o.paid
                            ? o.paid === value(o)
                              ? "Оплачен"
                              : "Внесено " + money(o.paid)
                            : "Не оплачен"}
                        </small>
                      </span>
                      <ChevronRight />
                    </button>
                  ))}
                </>
              )}
              {!(clients ? list : subset).length && (
                <div className="empty">
                  <ClipboardList />
                  <h3>
                    {orders.length
                      ? "Ничего не найдено"
                      : clients
                        ? "Пока нет клиентов"
                        : "Пока нет заказов"}
                  </h3>
                  {orders.length ? (
                    <button onClick={() => reset(view)}>
                      Сбросить фильтры
                    </button>
                  ) : (
                    <p>
                      {clients
                        ? "Клиенты появятся здесь после первого заказа."
                        : "Здесь появятся заявки с сайта и заказы, созданные в CRM."}
                    </p>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </section>
      {settings && (
        <Preferences
          prefs={prefs}
          close={() => configure(false)}
          save={setPrefs}
        />
      )}
      {current && (
        <Modal close={() => details("")} title={current[0].name}>
          <div className="history">
            <a href={"tel:" + customer}>{customer}</a>
            <p>
              Заказов на {money(sum(current, value))} · Остаток{" "}
              {money(sum(current, (o) => value(o) - o.paid))}
            </p>
            {current.map((o) => (
              <button key={o.id} onClick={() => open(o)}>
                №{o.id} · {quote(o).label}
                <Status status={o.status} />
              </button>
            ))}
            <button
              className="btn red"
              onClick={() =>
                open({ ...blank, name: current[0].name, phone: customer })
              }
            >
              Новый заказ
              <Plus size={17} />
            </button>
          </div>
        </Modal>
      )}
      {showTrash && (
        <Modal
          title="Корзина"
          close={() => {
            if (!busy) {
              toggleTrash(false);
              fail("");
            }
          }}
        >
          {message}
          {!trash.length && <p>В корзине нет заказов.</p>}
          {trash.map((item) => (
            <div className="trashEntry" key={item.id}>
              <div>
                №{item.id} · {item.name}
                <small>Удалён {day(item.deletedAt)}</small>
              </div>
              <button
                disabled={busy}
                className="lightLink"
                onClick={() => moveOrder(item, false)}
              >
                <Undo2 size={16} />
                Восстановить
              </button>
            </div>
          ))}
        </Modal>
      )}
      {order && (
        <Modal
          close={() => {
            if (!busy) {
              edit(null);
              fail("");
            }
          }}
          title={order.id ? "Заказ №" + order.id : "Новый заказ"}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit("save");
            }}
          >
            <div className="fieldrow">
              <label>
                Статус
                <select
                  value={order.status}
                  onChange={(e) => change({ status: +e.target.value })}
                >
                  {statuses.map((s, i) => (
                    <option value={i} key={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Срок выдачи
                <input
                  type="date"
                  value={order.deadline}
                  onChange={(e) => change({ deadline: e.target.value })}
                />
              </label>
            </div>
            <Contact order={order} change={change} />
            {order.id > 0 && (
              <a
                className="lightLink"
                href={
                  "https://wa.me/" +
                  order.phone.slice(1) +
                  "?text=" +
                  encodeURIComponent(
                    "Здравствуйте! Пишу по заказу №" +
                      order.id +
                      " в MaxPrint.kz.",
                  )
                }
                target="_blank"
                rel="noreferrer"
              >
                <WhatsApp />
                Написать клиенту
                <ArrowUpRight size={16} />
              </a>
            )}
            <Product
              order={order}
              change={(patch) => change({ ...patch, price: null })}
            />
            <div className="fieldrow">
              <label>
                Итого, ₸
                <input
                  type="number"
                  min={1}
                  max={999999999}
                  placeholder={order.qty ? String(quote(order).total) : "0"}
                  value={order.price ?? ""}
                  onChange={(e) =>
                    change({ price: e.target.value ? +e.target.value : null })
                  }
                />
              </label>
              <label>
                Оплачено, ₸
                <input
                  type="number"
                  min={0}
                  max={order.qty ? value(order) : 0}
                  value={order.paid || ""}
                  placeholder="0"
                  onChange={(e) => change({ paid: +e.target.value })}
                />
              </label>
            </div>
            <small>
              При изменении тиража или формата сумма пересчитается по прайсу.
              Можно указать согласованную цену вручную. Изменение оплаты попадёт
              в финансы датой сохранения.
            </small>
            <label>
              Заметки менеджера
              <textarea
                maxLength={3000}
                value={order.notes}
                onChange={(e) => change({ notes: e.target.value })}
              />
            </label>
            {message}
            <button className="btn red" disabled={busy}>
              {order.id ? "Сохранить изменения" : "Создать заказ"}
            </button>
            {order.id > 0 && (
              <button
                type="button"
                className="removeOrder"
                disabled={busy}
                onClick={() => moveOrder(order, true)}
              >
                <Trash2 size={17} />
                Удалить заказ
              </button>
            )}
          </form>
        </Modal>
      )}
    </main>
  );
}
