import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { dateAnnotations, employees } from "@/lib/schema";
import { eq, and, gte, lte } from "drizzle-orm";
import { nanoid } from "nanoid";
import { deny, getActor } from "@/lib/auth-utils";

export async function GET(request: NextRequest) {
  try {
    const actor = await getActor();
    if (!actor) return deny("Unauthorized", 401);
    if (!actor.viewTeamId) return NextResponse.json([]);
    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    const range = startDate && endDate ? and(gte(dateAnnotations.date, startDate), lte(dateAnnotations.date, endDate)) : undefined;
    const annotations = await db.select({ id: dateAnnotations.id, date: dateAnnotations.date, message: dateAnnotations.message, authorId: dateAnnotations.authorId, createdAt: dateAnnotations.createdAt, authorName: employees.name }).from(dateAnnotations).leftJoin(employees, eq(dateAnnotations.authorId, employees.id)).where(and(eq(dateAnnotations.teamId, actor.viewTeamId), range));
    return NextResponse.json(annotations);
  } catch {
    return NextResponse.json({ error: "Failed to fetch annotations" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await getActor();
    if (!actor) return deny("Unauthorized", 401);
    // Notes belong to your own team; managers may also post on teams they run
    if (!actor.viewTeamId || (actor.viewTeamId !== actor.teamId && !actor.canManage(actor.viewTeamId))) return deny("You can only add notes to your own team");

    const body = await request.json();
    const { date, message } = body;
    if (!date || !message?.trim()) return NextResponse.json({ error: "Date and message are required" }, { status: 400 });

    const annotation = await db.insert(dateAnnotations).values({ id: nanoid(), date, message: message.trim(), authorId: actor.id, teamId: actor.viewTeamId }).returning();
    return NextResponse.json({ ...annotation[0], authorName: actor.name }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to create annotation" }, { status: 500 });
  }
}
