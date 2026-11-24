import { NextRequest, NextResponse } from "next/server";
import { inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { weekAllocations } from "@/lib/schema";
import { swapEmployees } from "@/lib/allocation-engine";
import { deny, getActor } from "@/lib/auth-utils";

/** Admin direct swap between two WFH weeks of the same team. */
export async function POST(request: NextRequest) {
  try {
    const actor = await getActor();
    if (!actor) return deny("Unauthorized", 401);
    const body = await request.json();
    const { allocationId1, employeeId1, allocationId2, employeeId2 } = body;

    if (!allocationId1 || !employeeId1 || !allocationId2 || !employeeId2) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }
    const weeks = await db.select({ teamId: weekAllocations.teamId }).from(weekAllocations).where(inArray(weekAllocations.id, [allocationId1, allocationId2]));
    if (!weeks.length || !weeks.every((w) => actor.canManage(w.teamId))) return deny();

    const result = await swapEmployees(allocationId1, employeeId1, allocationId2, employeeId2);
    if (!result.success) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to swap employees" }, { status: 500 });
  }
}
