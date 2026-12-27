import { test } from "node:test";
import assert from "node:assert/strict";
import { quote, initial, phoneKey } from "../lib/price.ts";
test("Готовые тиражи на обоих форматах", () => {
  for (const [format, counts] of [
    [0, [300, 200, 150, 125, 75]],
    [1, [600, 400, 300, 250, 150]],
  ]) {
    counts.forEach((n, i) => {
      const q = quote({ ...initial, format, size: i + 4 });
      assert.equal(q.amount, n + " шт.");
      assert.equal(q.total, format ? 6000 : 4000);
    });
  }
});
test("Печать по площади и скидки", () => {
  for (const [qty, rate] of [
    [1, 6000],
    [2, 6000],
    [3, 5500],
    [4, 5500],
    [5, 5000],
    [9, 5000],
    [10, 4500],
    [14, 4500],
    [15, 4000],
  ]) {
    assert.equal(quote({ ...initial, kind: 1, qty }).total, rate * qty);
  }
  assert.equal(quote({ ...initial, kind: 1, size: 8 }).amount, "До 200 шт.");
});
test("UV DTF по листам и рулоном", () => {
  for (const [format, qty, total] of [
    [0, 1, 3500],
    [1, 3, 15000],
    [2, 4, 40000],
    [2, 5, 42500],
    [2, 10, 75000],
    [2, 20, 130000],
  ]) {
    assert.equal(quote({ ...initial, kind: 2, format, qty }).total, total);
  }
});
test("Проверка параметров и нормализация контакта", () => {
  for (const patch of [
    { format: 2 },
    { kind: 5 },
    { qty: 0 },
    { qty: 1.4 },
    { qty: 1e9 },
    { size: 9 },
  ])
    assert.throws(() => quote({ ...initial, ...patch }));
  assert.equal(phoneKey("8 (747) 514-58-05"), phoneKey("+7 747 514 5805"));
});
