import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { and, eq, or } from "drizzle-orm";
import { auth } from "./auth";
import { db } from "./db";
import { employees, spectatorAccess, teams } from "./schema";

export const TEAM_COOKIE = "wfh-team";
type Emp = typeof employees.$inferSelect;
export type Actor = Emp & { isSuperAdmin: boolean; viewTeamId: string | null; visibleTeamIds: string[]; canManage: (teamId: string | null | undefined) => boolean };

/** Super admin sees every team, spectators only teams granted to them, everyone else just their own team. */
export async function visibleTeamIds(emp: Emp): Promise<string[]> {
  if (emp.role === "super_admin") return (await db.select({ id: teams.id }).from(teams)).map((t) => t.id);
  if (emp.wfhType === "spectator") return (await db.select({ id: spectatorAccess.teamId }).from(spectatorAccess).where(eq(spectatorAccess.employeeId, emp.id))).map((t) => t.id);
  return emp.teamId ? [emp.teamId] : [];
}

/** Signed-in employee plus the team they're viewing (cookie pick, else home team, else first visible). */
export async function getActor(): Promise<Actor | null> {
  const session = await auth();
  if (!session?.user?.email) return null;
  const [emp] = await db.select().from(employees).where(eq(employees.email, session.user.email)).limit(1);
  if (!emp) return null;
  const [visible, store] = await Promise.all([visibleTeamIds(emp), cookies()]);
  const wanted = store.get(TEAM_COOKIE)?.value, isSuperAdmin = emp.role === "super_admin";
  const viewTeamId = wanted && visible.includes(wanted) ? wanted : emp.teamId && visible.includes(emp.teamId) ? emp.teamId : visible[0] ?? null;
  return { ...emp, isSuperAdmin, viewTeamId, visibleTeamIds: visible, canManage: (teamId) => !!teamId && (isSuperAdmin || (emp.role === "lead" && emp.teamId === teamId)) };
}

export const deny = (error = "Admin access required", status = 403) => NextResponse.json({ error }, { status });

/** Alert recipients for a team: its active leads plus super admins (`superOnly` skips leads). */
export async function managerIds(teamId: string | null, { superOnly = false } = {}) {
  const lead = !superOnly && teamId ? and(eq(employees.role, "lead"), eq(employees.teamId, teamId)) : undefined;
  const rows = await db.select({ id: employees.id }).from(employees).where(and(eq(employees.isActive, true), or(eq(employees.role, "super_admin"), lead)));
  return rows.map((r) => r.id);
}
