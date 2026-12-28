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
  instance = handle;
  return handle;
}
