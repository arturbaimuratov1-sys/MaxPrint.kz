import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
export const directory = process.env.MAXPRINT_DIR || "data";
let instance: DatabaseSync;
export function db() {
  if (instance) return instance;
  mkdirSync(directory, { recursive: true });
  const handle = new DatabaseSync(directory + "/maxprint.sqlite");
  handle.exec(`PRAGMA busy_timeout=4000;
 PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, phone TEXT, kind INTEGER, size INTEGER, format INTEGER, qty INTEGER, comment TEXT, notes TEXT, paid INTEGER, status INTEGER, deadline TEXT, source TEXT, created TEXT, version INTEGER, price INTEGER);
 CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires INTEGER);
 CREATE TABLE IF NOT EXISTS attempts (type TEXT, ts INTEGER);`);
  if (
    !handle
      .prepare("PRAGMA table_info(orders)")
      .all()
      .some((column) => column.name === "price")
  )
    handle.exec("ALTER TABLE orders ADD COLUMN price INTEGER");
  if (
    !handle
      .prepare("PRAGMA table_info(orders)")
      .all()
      .some((column) => column.name === "deletedAt")
  )
    handle.exec("ALTER TABLE orders ADD COLUMN deletedAt TEXT");
  // A one-time Railway volume bootstrap. Never overwrite an existing order.
  const seed = process.env.CRM_IMPORT_JSON;
  if (seed) {
    handle.exec("BEGIN IMMEDIATE");
    try {
      if (!handle.prepare("SELECT 1 FROM orders LIMIT 1").get()) {
        const { orders } = JSON.parse(seed);
        if (!Array.isArray(orders) || !orders.length)
          throw Error("Invalid CRM import");
        const fields = [
          "id",
          "name",
          "phone",
          "kind",
          "size",
          "format",
          "qty",
          "comment",
          "notes",
          "paid",
          "status",
          "deadline",
          "source",
          "created",
          "version",
          "price",
        ];
        const insert = handle.prepare(
          "INSERT INTO orders (" +
            fields.join(",") +
            ",deletedAt) VALUES (" +
            fields.map(() => "?").join(",") +
            ",?)",
        );
        for (const order of orders) {
          if (!Number.isSafeInteger(order.id) || order.id < 1)
            throw Error("Invalid order ID");
          insert.run(
            ...fields.map((field) => order[field]),
            order.deletedAt ?? null,
          );
        }
      }
      handle.exec("COMMIT");
    } catch {
      handle.exec("ROLLBACK");
      handle.close();
      throw Error("CRM import failed. Check the backup format.");
    }
  }
  // Capture only changes to the cumulative paid field, atomically with the order.
  handle.exec(`
    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY, day TEXT NOT NULL, amount INTEGER NOT NULL,
      category TEXT NOT NULL, note TEXT NOT NULL, version INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS payments (
      orderId INTEGER NOT NULL, amount INTEGER NOT NULL, recorded TEXT NOT NULL
    );
    CREATE TRIGGER IF NOT EXISTS initial_payment AFTER INSERT ON orders
    WHEN NEW.paid > 0 BEGIN
      INSERT INTO payments VALUES (NEW.id,NEW.paid,NEW.created);
    END;
    CREATE TRIGGER IF NOT EXISTS payment_change AFTER UPDATE OF paid ON orders
    WHEN NEW.paid != OLD.paid BEGIN
      INSERT INTO payments VALUES (NEW.id,NEW.paid-OLD.paid,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
    END;
  `);
  instance = handle;
  return handle;
}
