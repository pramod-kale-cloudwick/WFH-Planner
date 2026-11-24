import { eq, inArray, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { db } from "./db";
import { spectatorAccess, teams } from "./schema";
import { LIMITS } from "./employee-validation";
import type { Role } from "@/types";

export const ASSIGNABLE_ROLES: Role[] = ["lead", "employee"];
export const cleanTeamName = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, LIMITS.team) : "");

/** Case-insensitive name clash, optionally ignoring one team (rename). */
export async function teamNameTaken(name: string, exceptId?: string) {
  const rows = await db.select({ id: teams.id }).from(teams).where(sql`lower(${teams.name}) = ${name.toLowerCase()}`);
  return rows.some((r) => r.id !== exceptId);
}

/** Keeps only ids of teams that exist, deduped. */
export async function validTeamIds(ids: unknown): Promise<string[]> {
  const list = Array.isArray(ids) ? [...new Set(ids.filter((i): i is string => typeof i === "string"))] : [];
  if (!list.length) return [];
  return (await db.select({ id: teams.id }).from(teams).where(inArray(teams.id, list))).map((t) => t.id);
}

/** Batch ops replacing a spectator's viewable teams. */
export const replaceSpectatorAccess = (employeeId: string, teamIds: string[]): [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]] => [
  db.delete(spectatorAccess).where(eq(spectatorAccess.employeeId, employeeId)),
  ...(teamIds.length ? [db.insert(spectatorAccess).values(teamIds.map((teamId) => ({ employeeId, teamId })))] : []),
];
