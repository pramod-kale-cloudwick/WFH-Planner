import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { settings } from "@/lib/schema";
import { eq } from "drizzle-orm";
import { deny, getActor } from "@/lib/auth-utils";
import { getSettings, rebalanceSchedule } from "@/lib/allocation-engine";

export async function GET() {
  try {
    const actor = await getActor();
    if (!actor) return deny("Unauthorized", 401);
    if (!actor.viewTeamId) return NextResponse.json({ error: "No team access" }, { status: 404 });
    return NextResponse.json(await getSettings(actor.viewTeamId));
  } catch {
    return NextResponse.json({ error: "Failed to fetch settings" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const actor = await getActor();
    if (!actor?.viewTeamId || !actor.canManage(actor.viewTeamId)) return deny();
    const teamId = actor.viewTeamId;
    const { availableSeats, wfhPerWeek, weekCycleLength } = await request.json();

    const existing = await getSettings(teamId);
    const [updated] = await db.update(settings).set({
      ...(availableSeats !== undefined && { availableSeats }),
      ...(wfhPerWeek !== undefined && { wfhPerWeek }),
      ...(weekCycleLength !== undefined && { weekCycleLength }),
    }).where(eq(settings.id, existing.id)).returning();

    if (updated.availableSeats !== existing.availableSeats) await rebalanceSchedule(teamId, `seats changed to ${updated.availableSeats}`).catch(console.error);
    return NextResponse.json(updated);
  } catch {
    return NextResponse.json({ error: "Failed to update settings" }, { status: 500 });
  }
}
