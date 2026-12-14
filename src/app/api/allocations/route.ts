import { NextRequest, NextResponse } from "next/server";
import { getAllocationsForMonth, getAllocationsFrom, generateSchedule, resetSchedule, notifyScheduleChanges } from "@/lib/allocation-engine";
import { deny, getActor } from "@/lib/auth-utils";

export async function GET(request: NextRequest) {
  try {
    const actor = await getActor();
    if (!actor) return deny("Unauthorized", 401);
    if (!actor.viewTeamId) return NextResponse.json([]);
    const { searchParams } = new URL(request.url);
    const from = searchParams.get("from");
    if (from) return /^\d{4}-\d{2}-\d{2}$/.test(from) ? NextResponse.json(await getAllocationsFrom(actor.viewTeamId, from, 52)) : NextResponse.json({ error: "from must be yyyy-MM-dd" }, { status: 400 });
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
