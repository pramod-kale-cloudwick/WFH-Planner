import { NextRequest, NextResponse } from "next/server";
import { deny, getActor } from "@/lib/auth-utils";
import { setWeekMember } from "@/lib/allocation-engine";

export async function POST(request: NextRequest) {
  try {
    const actor = await getActor();
    if (!actor?.viewTeamId || !actor.canManage(actor.viewTeamId)) return deny();
    const { weekStart, employeeId, action, force } = await request.json();
    if (!weekStart || !employeeId || !["add", "remove"].includes(action)) return NextResponse.json({ error: "weekStart, employeeId and action (add | remove) are required" }, { status: 400 });

    const result = await setWeekMember(actor.viewTeamId, weekStart, employeeId, action, !!force);
    if (!result.ok) return NextResponse.json({ error: result.error, needsConfirm: result.needsConfirm }, { status: result.status });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to update week" }, { status: 500 });
  }
}
