import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { swapHistory, employees, weekAllocations } from "@/lib/schema";
import { eq, desc } from "drizzle-orm";
import { deny, getActor } from "@/lib/auth-utils";

export async function GET() {
  try {
    const actor = await getActor();
    if (!actor) return deny("Unauthorized", 401);
    if (!actor.viewTeamId) return NextResponse.json([]);
    const swaps = await db.select({
      id: swapHistory.id,
      allocationId: swapHistory.allocationId,
      fromEmployeeId: swapHistory.fromEmployeeId,
      toEmployeeId: swapHistory.toEmployeeId,
      swappedAt: swapHistory.swappedAt,
      weekStart: weekAllocations.weekStart,
      weekEnd: weekAllocations.weekEnd,
      weekNumber: weekAllocations.weekNumber,
    }).from(swapHistory)
      .innerJoin(weekAllocations, eq(swapHistory.allocationId, weekAllocations.id))
      .where(eq(weekAllocations.teamId, actor.viewTeamId))
      .orderBy(desc(swapHistory.swappedAt));

    const allEmps = await db.select({ id: employees.id, name: employees.name }).from(employees);
    const empMap = new Map(allEmps.map((e) => [e.id, e.name]));

    const result = swaps.map((s) => ({
      ...s,
      fromEmployeeName: empMap.get(s.fromEmployeeId) || "Unknown",
      toEmployeeName: empMap.get(s.toEmployeeId) || "Unknown",
    }));

    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Failed to fetch swap history" }, { status: 500 });
  }
}
