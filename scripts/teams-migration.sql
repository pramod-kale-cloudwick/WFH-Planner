-- Multi-team phase 1: additive only, safe while the old code is still live. Run once per database:
--   turso db shell <db> < scripts/teams-migration.sql
CREATE TABLE IF NOT EXISTS teams (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS teams_name_unique ON teams (name);
INSERT OR IGNORE INTO teams (id, name, created_at) VALUES ('team_frontend', 'Frontend', CAST(strftime('%s', 'now') AS INTEGER));

CREATE TABLE IF NOT EXISTS spectator_access (
  employee_id TEXT NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  PRIMARY KEY (employee_id, team_id)
);

ALTER TABLE employees ADD COLUMN team_id TEXT REFERENCES teams(id);
ALTER TABLE employees ADD COLUMN role TEXT NOT NULL DEFAULT 'employee';
ALTER TABLE week_allocations ADD COLUMN team_id TEXT REFERENCES teams(id);
ALTER TABLE settings ADD COLUMN team_id TEXT REFERENCES teams(id);
ALTER TABLE date_annotations ADD COLUMN team_id TEXT REFERENCES teams(id);

UPDATE employees SET team_id = 'team_frontend' WHERE team_id IS NULL;
UPDATE week_allocations SET team_id = 'team_frontend' WHERE team_id IS NULL;
UPDATE settings SET team_id = 'team_frontend' WHERE team_id IS NULL;
UPDATE date_annotations SET team_id = 'team_frontend' WHERE team_id IS NULL;
UPDATE employees SET role = CASE WHEN lower(email) = 'pramod.kale@cloudwick.com' THEN 'super_admin' WHEN is_admin = 1 THEN 'lead' ELSE 'employee' END;
INSERT OR IGNORE INTO spectator_access (employee_id, team_id) SELECT id, team_id FROM employees WHERE wfh_type = 'spectator' AND team_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS employees_team_idx ON employees (team_id);
CREATE INDEX IF NOT EXISTS week_allocations_team_week_idx ON week_allocations (team_id, week_start);
CREATE UNIQUE INDEX IF NOT EXISTS settings_team_unique ON settings (team_id);
CREATE INDEX IF NOT EXISTS date_annotations_team_idx ON date_annotations (team_id, date);
