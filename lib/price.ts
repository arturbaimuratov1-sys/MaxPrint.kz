export const kinds = ["Готовые тиражи", "Печать по площади", "UV DTF печать"];
export const sizes = [4, 5, 6, 7, 8];
export const uv = [
  "A4 · 21 × 29 см",
  "A3 · 29 × 40 см",
  "Рулон · ширина 30 см",
];
export const statuses = [
  "Новый",
  "Согласование",
  "В печати",
  "Готов",
  "Выдан",
  "Отменён",
];
export const tariffs = [
  [
    [1, 6000],
    [3, 5500],
    [5, 5000],
    [10, 4500],
    [15, 4000],
  ],
  [
    [1, 10000],
    [5, 8500],
    [10, 7500],
    [20, 6500],
  ],
];
export type Spec = { kind: number; size: number; format: number; qty: number };
export const initial: Spec = { kind: 0, size: 5, format: 0, qty: 1 };
export function money(n: number) {
  return n.toLocaleString("ru-RU") + " ₸";
}
export function quote({ kind, size, format, qty }: Spec) {
  const i = sizes.indexOf(size);
  if (
    ![0, 1, 2].includes(kind) ||
    i < 0 ||
    !Number.isInteger(format) ||
    format < 0 ||
    format > [1, 0, 2][kind] ||
    !Number.isInteger(qty) ||
    qty < 1 ||
    qty > 9999
  )
    throw Error("Проверьте параметры печати");
  const rate = (index: number) =>
    tariffs[index].filter(([from]) => qty >= from).at(-1)![1];
  const unit =
    kind === 0
      ? format
        ? 6000
        : 4000
      : kind === 1
        ? rate(0)
        : [3500, 5000, rate(1)][format];
  const count =
    (kind === 1
      ? [600, 400, 300, 250, 200]
      : format
        ? [600, 400, 300, 250, 150]
        : [300, 200, 150, 125, 75])[i] * qty;
  const detail =
    kind === 0
      ? (format ? "100 × 100" : "50 × 100") + " см × " + qty + " л."
      : kind === 1
        ? qty + " м²"
        : format === 2
          ? qty + " пог. м"
          : (format ? "A3" : "A4") + " × " + qty + " л.";
  const label =
    kind === 2 ? "UV DTF · " + detail : "Винил " + size + " см · " + detail;
  return {
    label,
    unit,
    total: unit * qty,
    amount:
      kind === 2
        ? ""
        : (kind === 1 ? "До " : "") + count.toLocaleString("ru-RU") + " шт.",
  };
}
export type Order = Spec & {
  price?: number | null;
  id: number;
  name: string;
  phone: string;
  comment: string;
  notes: string;
  paid: number;
  status: number;
  deadline: string;
  created: string;
  version: number;
  source: string;
};
export const blank: Order = {
  ...initial,
  id: 0,
  name: "",
  phone: "",
  comment: "",
  notes: "",
  paid: 0,
  status: 0,
  deadline: "",
  created: "",
  version: 0,
  source: "CRM",
};
export function phoneKey(s: string) {
  return s.replace(/\D/g, "").replace(/^[78](?=\d{10}$)/, "");
}
export const wa = "https://wa.me/77475145805";
export const tel = "+7 747 514 5805";
