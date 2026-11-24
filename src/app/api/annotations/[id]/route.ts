import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { dateAnnotations } from "@/lib/schema";
import { eq } from "drizzle-orm";
import { deny, getActor } from "@/lib/auth-utils";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const actor = await getActor();
    if (!actor) return deny("Unauthorized", 401);

    const { id } = await params;
    const [annotation] = await db.select().from(dateAnnotations).where(eq(dateAnnotations.id, id)).limit(1);
    if (!annotation) return NextResponse.json({ error: "Annotation not found" }, { status: 404 });
    if (actor.id !== annotation.authorId && !actor.canManage(annotation.teamId)) return deny("You can only delete your own annotations");

    await db.delete(dateAnnotations).where(eq(dateAnnotations.id, id));
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to delete annotation" }, { status: 500 });
  }
}
