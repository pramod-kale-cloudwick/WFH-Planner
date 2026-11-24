import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { dateAnnotations, employees, settings, spectatorAccess, teams } from "@/lib/schema";
import { deny, getActor } from "@/lib/auth-utils";
import { clearAllocations } from "@/lib/allocation-engine";
import { cleanTeamName, teamNameTaken } from "@/lib/teams";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const [actor, { id }, body] = await Promise.all([getActor(), params, request.json()]);
    if (!actor?.isSuperAdmin) return deny("Super admin access required");
    const name = cleanTeamName(body.name);
    if (name.length < 2) return NextResponse.json({ error: "Team name must be at least 2 characters" }, { status: 400 });
    if (await teamNameTaken(name, id)) return NextResponse.json({ error: "A team with this name already exists" }, { status: 409 });
    const [team] = await db.update(teams).set({ name }).where(eq(teams.id, id)).returning();
    return team ? NextResponse.json(team) : NextResponse.json({ error: "Team not found" }, { status: 404 });
  } catch {
    return NextResponse.json({ error: "Failed to rename team" }, { status: 500 });
  }
}

/** Only empty teams can go; their schedule, settings, notes and spectator grants go with them. */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const [actor, { id }] = await Promise.all([getActor(), params]);
    if (!actor?.isSuperAdmin) return deny("Super admin access required");
    const [member] = await db.select({ id: employees.id }).from(employees).where(eq(employees.teamId, id)).limit(1);
    if (member) return NextResponse.json({ error: "Move or remove everyone in this team first" }, { status: 400 });
    await clearAllocations(id);
    await db.batch([db.delete(settings).where(eq(settings.teamId, id)), db.delete(dateAnnotations).where(eq(dateAnnotations.teamId, id)), db.delete(spectatorAccess).where(eq(spectatorAccess.teamId, id)), db.delete(teams).where(eq(teams.id, id))]);
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to delete team" }, { status: 500 });
  }
}
