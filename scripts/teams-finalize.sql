-- Multi-team phase 2: run once, right after the new code is live. Also tags rows the old code wrote in between.
--   turso db shell <db> < scripts/teams-finalize.sql
UPDATE employees SET team_id = 'team_frontend' WHERE team_id IS NULL;
UPDATE week_allocations SET team_id = 'team_frontend' WHERE team_id IS NULL;
UPDATE settings SET team_id = 'team_frontend' WHERE team_id IS NULL;
UPDATE date_annotations SET team_id = 'team_frontend' WHERE team_id IS NULL;
UPDATE employees SET role = 'super_admin' WHERE lower(email) = 'pramod.kale@cloudwick.com';
UPDATE employees SET role = 'lead' WHERE role = 'employee' AND is_admin = 1;
INSERT OR IGNORE INTO spectator_access (employee_id, team_id) SELECT id, team_id FROM employees WHERE wfh_type = 'spectator' AND team_id IS NOT NULL;
ALTER TABLE employees DROP COLUMN is_admin;
