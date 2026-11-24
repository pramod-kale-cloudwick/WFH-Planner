import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { dateAnnotations, employees } from "@/lib/schema";
import { eq, desc } from "drizzle-orm";
import { deny, getActor } from "@/lib/auth-utils";

export async function GET() {
  try {
    const actor = await getActor();
    if (!actor) return deny("Unauthorized", 401);
    if (!actor.viewTeamId) return NextResponse.json([]);
    const recent = await db.select({ id: dateAnnotations.id, date: dateAnnotations.date, message: dateAnnotations.message, authorId: dateAnnotations.authorId, createdAt: dateAnnotations.createdAt, authorName: employees.name }).from(dateAnnotations).leftJoin(employees, eq(dateAnnotations.authorId, employees.id)).where(eq(dateAnnotations.teamId, actor.viewTeamId)).orderBy(desc(dateAnnotations.createdAt)).limit(10);
    return NextResponse.json(recent);
  } catch {
    return NextResponse.json({ error: "Failed to fetch recent annotations" }, { status: 500 });
  }
}
