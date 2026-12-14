import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { asc, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { teams } from "@/lib/schema";
import { ADMIN_MODE_COOKIE, deny, getActor, TEAM_COOKIE } from "@/lib/auth-utils";
import type { Me } from "@/types";

export async function GET() {
  try {
    const actor = await getActor();
    if (!actor) return deny("Unauthorized", 401);
    const visible = actor.visibleTeamIds.length ? await db.select({ id: teams.id, name: teams.name }).from(teams).where(inArray(teams.id, actor.visibleTeamIds)).orderBy(asc(teams.name)) : [];
    const me: Me = { employeeId: actor.id, role: actor.role, teamId: actor.teamId, viewTeamId: actor.viewTeamId, teams: visible, canManage: actor.canManage(actor.viewTeamId), isSuperAdmin: actor.isSuperAdmin, hasSuperAdminRole: actor.hasSuperAdminRole };
    return NextResponse.json(me);
  } catch {
    return NextResponse.json({ error: "Failed to load profile" }, { status: 500 });
  }
}

/** Switches the team in view; only teams the caller may see are accepted. */
export async function POST(request: NextRequest) {
  try {
    const [actor, { teamId }] = await Promise.all([getActor(), request.json()]);
    if (!actor) return deny("Unauthorized", 401);
    if (!actor.visibleTeamIds.includes(teamId)) return deny("You don't have access to that team");
    (await cookies()).set(TEAM_COOKIE, teamId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to switch team" }, { status: 500 });
  }
}

/** Super admin only: turn admin powers off (act as an employee) or back on. */
export async function PATCH(request: NextRequest) {
  try {
    const [actor, { superAdminMode }] = await Promise.all([getActor(), request.json()]);
    if (!actor?.hasSuperAdminRole) return deny("Super admin access required");
    if (typeof superAdminMode !== "boolean") return NextResponse.json({ error: "superAdminMode must be a boolean" }, { status: 400 });
    const store = await cookies();
    if (superAdminMode) store.delete(ADMIN_MODE_COOKIE);
    else store.set(ADMIN_MODE_COOKIE, "off", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to switch mode" }, { status: 500 });
  }
}
