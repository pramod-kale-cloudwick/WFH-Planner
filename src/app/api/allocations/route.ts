import { NextRequest, NextResponse } from "next/server";
import { getAllocationsForMonth, generateSchedule, resetSchedule, notifyScheduleChanges } from "@/lib/allocation-engine";
import { deny, getActor } from "@/lib/auth-utils";

export async function GET(request: NextRequest) {
  try {
    const actor = await getActor();
    if (!actor) return deny("Unauthorized", 401);
    if (!actor.viewTeamId) return NextResponse.json([]);
    const { searchParams } = new URL(request.url);
    const year = parseInt(searchParams.get("year") || new Date().getFullYear().toString());
    const month = parseInt(searchParams.get("month") || new Date().getMonth().toString());

    const allocations = await getAllocationsForMonth(actor.viewTeamId, year, month);
    return NextResponse.json(allocations);
  } catch {
    return NextResponse.json({ error: "Failed to fetch allocations" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await getActor();
    if (!actor?.viewTeamId || !actor.canManage(actor.viewTeamId)) return deny();
    const body = await request.json();
    const { weeksCount = 20, mode } = body;
    const reset = mode === "reset";
    await notifyScheduleChanges(await (reset ? resetSchedule(actor.viewTeamId, weeksCount) : generateSchedule(actor.viewTeamId, weeksCount)), reset ? "admin reset the schedule from this week" : "admin regenerated the schedule");
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to generate allocations" }, { status: 500 });
  }
}
