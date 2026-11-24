import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { employees, notifications } from "@/lib/schema";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { deny, getActor } from "@/lib/auth-utils";
import { rebalanceSchedule } from "@/lib/allocation-engine";
import { replaceSpectatorAccess, validTeamIds } from "@/lib/teams";

/**
 * Super admin only. Pending request: `approve` switches them to view-only on `teamIds` and re-plans, reject keeps them as is.
 * Existing spectator: replaces the teams they may view with `teamIds`.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const [actor, { id }, body] = await Promise.all([getActor(), params, request.json()]);
    if (!actor?.isSuperAdmin) return deny("Super admin access required");
    const [emp] = await db.select().from(employees).where(eq(employees.id, id)).limit(1);
    if (!emp) return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    const pending = emp.spectatorRequested, approve = pending ? !!body.approve : true;
    if (!pending && emp.wfhType !== "spectator") return NextResponse.json({ error: "No pending Spectator request" }, { status: 400 });
    const teamIds = approve ? await validTeamIds(body.teamIds) : [];
    if (approve && !teamIds.length) return NextResponse.json({ error: "Pick at least one team they can view" }, { status: 400 });

    const message = !pending ? "Your spectator access was updated." : approve ? "Your Spectator request was approved. You're view-only and not part of the plan." : "Your Spectator request was declined. You stay in the plan as before.";
    await db.batch([
      db.insert(notifications).values({ id: nanoid(), employeeId: id, message }),
      ...(pending ? [db.update(employees).set({ spectatorRequested: false, ...(approve && { wfhType: "spectator" as const, fixedDays: "[]" }) }).where(eq(employees.id, id))] : []),
      ...(approve ? replaceSpectatorAccess(id, teamIds) : []),
    ]);
    if (pending && approve) await rebalanceSchedule(emp.teamId, `${emp.name} became a spectator`).catch(console.error);
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to update Spectator request" }, { status: 500 });
  }
}
