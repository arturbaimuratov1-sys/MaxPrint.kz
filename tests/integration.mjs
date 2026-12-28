import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import { sendOrder } from "../bot/crm.mjs";
const env = {
  ...process.env,
  MAXPRINT_DIR: mkdtempSync(join(tmpdir(), "maxprint-")),
  CRM_BOT_SECRET: randomUUID(),
  CRM_PASSWORD: randomUUID(),
  CRM_URL: "http://127.0.0.1:3492",
};
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3492"],
  { env, stdio: "inherit" },
);
try {
  for (let i = 0; i < 50; i++) {
    if (
      await fetch(env.CRM_URL + "/api/health")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await sleep(200);
  }
  const order = {
    name: "Demo",
    phone: "+77000000000",
    kind: 2,
    format: 2,
    size: 5,
    qty: 10,
    price: 75000,
    comment: "",
    paid: 75000,
    status: 4,
  };
  assert.equal(
    (await fetch(env.CRM_URL + "/api/telegram", { method: "POST" })).status,
    401,
  );
  assert.ok((await sendOrder(env, "11:22", { ...order, price: 100 })).conflict);
  const first = await sendOrder(env, "11:22", order);
  assert.equal(first.id, 1);
  assert.deepEqual(await sendOrder(env, "11:22", order), first);
  const login = await fetch(env.CRM_URL + "/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "login", password: env.CRM_PASSWORD }),
  });
  const { orders } = await (
    await fetch(env.CRM_URL + "/api", {
      headers: { cookie: login.headers.get("set-cookie").split(";")[0] },
    })
  ).json();
  assert.equal(orders.length, 1);
  assert.equal(orders[0].status, 0);
  assert.equal(orders[0].source, "Telegram");
  assert.equal(orders[0].paid, 0);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const change = (action, version, session = cookie) =>
    fetch(env.CRM_URL + "/api", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie: session },
      body: JSON.stringify({ action, order: { ...orders[0], version } }),
    });
  const list = async () =>
    (await fetch(env.CRM_URL + "/api", { headers: { cookie } })).json();
  assert.equal((await change("delete", 1, "")).status, 401);
  assert.equal((await change("delete", 1)).status, 200);
  const deleted = await list();
  assert.equal(deleted.orders.length, 0);
  assert.equal(deleted.trash[0].id, 1);
  assert.equal((await change("save", 2)).status, 409);
  assert.equal((await change("restore", 1)).status, 409);
  assert.equal((await change("restore", 2)).status, 200);
  const restored = await list();
  assert.equal(restored.trash.length, 0);
  assert.deepEqual(restored.orders[0], { ...orders[0], version: 3 });
  console.log("PASS: delete, stale version, restore");
  console.log("PASS: authorization, price, duplicate, source, status, payment");
} finally {
  server.kill();
}
