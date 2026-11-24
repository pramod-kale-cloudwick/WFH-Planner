import { NextResponse } from "next/server";
import { clearAllocations } from "@/lib/allocation-engine";
import { deny, getActor } from "@/lib/auth-utils";

export async function DELETE() {
  try {
    const actor = await getActor();
    if (!actor?.viewTeamId || !actor.canManage(actor.viewTeamId)) return deny();
    await clearAllocations(actor.viewTeamId);
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to clear allocations" }, { status: 500 });
  }
}
