-- Web Push subscriptions (Friday "next week WFH" digest). Additive, run once per database:
--   turso db shell <db> < scripts/push-migration.sql
CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint TEXT PRIMARY KEY NOT NULL,
  employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS push_subscriptions_employee_idx ON push_subscriptions (employee_id);
