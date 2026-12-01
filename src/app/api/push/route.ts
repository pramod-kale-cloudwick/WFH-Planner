import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { pushSubscriptions } from "@/lib/schema";
import { deny, getActor } from "@/lib/auth-utils";

const isUrl = (v: unknown): v is string => typeof v === "string" && /^https:\/\//.test(v) && v.length <= 1000;
const isKey = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 200;

export async function POST(request: NextRequest) {
  try {
    const actor = await getActor();
    if (!actor) return deny("Unauthorized", 401);
    const { endpoint, keys } = await request.json();
    if (!isUrl(endpoint) || !isKey(keys?.p256dh) || !isKey(keys?.auth)) return NextResponse.json({ error: "Invalid subscription" }, { status: 400 });
    const row = { endpoint, employeeId: actor.id, p256dh: keys.p256dh, auth: keys.auth };
    await db.insert(pushSubscriptions).values(row).onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: row });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to save subscription" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const actor = await getActor();
    if (!actor) return deny("Unauthorized", 401);
    const { endpoint } = await request.json();
    if (!isUrl(endpoint)) return NextResponse.json({ error: "Invalid endpoint" }, { status: 400 });
    await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.employeeId, actor.id)));
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to remove subscription" }, { status: 500 });
  }
}
