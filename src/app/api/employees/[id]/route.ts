import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { employees, allocationEmployees, swapHistory, swapRequests, dateAnnotations, dayBumps, notifications, employeeAway, spectatorAccess, pushSubscriptions } from "@/lib/schema";
import { and, eq, ne, or, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { deny, getActor, managerIds } from "@/lib/auth-utils";
import { rebalanceSchedule } from "@/lib/allocation-engine";
import { firstError, validateEmployee } from "@/lib/employee-validation";
import { ASSIGNABLE_ROLES, replaceSpectatorAccess, validTeamIds } from "@/lib/teams";
import type { Role } from "@/types";

const TYPE_CHANGE_MESSAGES: Record<string, string> = {
  permanent_wfo: "You'll always work from office. Future WFH weeks are re-planned (next week stays as is).",
  permanent_wfh: "You'll always work from home. Future weeks are re-planned (next week stays as is).",
  rotating: "You're in the rotation now. Future weeks are re-planned (next week stays as is).",
  spectator: "You're a spectator now: view only, not part of the plan.",
};

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const [actor, { id }] = await Promise.all([getActor(), params]);
    if (!actor) return deny("Unauthorized", 401);

    const [emp] = await db.select().from(employees).where(eq(employees.id, id)).limit(1);
    if (!emp) return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    const isSelf = emp.id === actor.id, admin = actor.canManage(emp.teamId) && (actor.isSuperAdmin || emp.role !== "super_admin");
    if (!admin && !isSelf) return deny("You can only edit your own profile");

    const body = await request.json();
    // Email is the login link to the session, so changing your own would lock you out
    const canChangeEmail = admin && !isSelf;
    const { errors, data, valid } = validateEmployee({ ...body, email: canChangeEmail ? body.email : undefined }, { partial: true, currentType: emp.wfhType });
    if (!valid) return NextResponse.json({ error: firstError(errors), errors }, { status: 400 });
    // Only the super admin grants Spectator; anyone else picking it files a request and leaves type + fixed days untouched
    const requested = !actor.isSuperAdmin && data.wfhType === "spectator" && emp.wfhType !== "spectator";
    const { name, email, designation, color } = data, wfhType = requested ? undefined : data.wfhType, fixedDays = requested ? undefined : data.fixedDays;
    if (email && (await db.select({ id: employees.id }).from(employees).where(and(sql`lower(${employees.email}) = ${email}`, ne(employees.id, id))).limit(1)).length) return NextResponse.json({ error: "Another employee already uses this email", errors: { email: "Email already in use" } }, { status: 409 });
    const isActive = admin && typeof body.isActive === "boolean" ? body.isActive : undefined;
    const [teamId] = actor.isSuperAdmin && body.teamId !== undefined ? await validTeamIds([body.teamId]) : [];
    const role: Role | undefined = actor.isSuperAdmin && emp.role !== "super_admin" && ASSIGNABLE_ROLES.includes(body.role) ? body.role : undefined;

    const [updated] = await db.update(employees).set({
      ...(name !== undefined && { name }),
      ...(email !== undefined && { email }),
      ...(designation !== undefined && { designation }),
      ...(wfhType !== undefined && { wfhType }),
      ...(fixedDays !== undefined && { fixedDays: JSON.stringify(fixedDays) }),
      ...(isActive !== undefined && { isActive }),
      ...(color !== undefined && { color }),
      ...(teamId && { teamId }),
      ...(role && { role }),
      ...((requested || wfhType === "spectator") && { spectatorRequested: requested }),
    }).where(eq(employees.id, id)).returning();
    if (requested && !emp.spectatorRequested) {
      const ids = await managerIds(updated.teamId, { superOnly: true });
      if (ids.length) await db.insert(notifications).values(ids.map((employeeId) => ({ id: nanoid(), employeeId, message: `${updated.name} requested Spectator access. Approve or reject it from Employees.` })));
    }
    // Direct spectator grant defaults to the home team; leaving spectator drops all grants
    if (updated.wfhType !== emp.wfhType && (updated.wfhType === "spectator" || emp.wfhType === "spectator")) await db.batch(replaceSpectatorAccess(id, updated.wfhType === "spectator" && updated.teamId ? [updated.teamId] : []));

    const typeChanged = updated.wfhType !== emp.wfhType, teamChanged = updated.teamId !== emp.teamId;
    if (typeChanged || teamChanged || updated.isActive !== emp.isActive || updated.fixedDays !== emp.fixedDays) {
      const reason = teamChanged ? `${updated.name} moved teams` : `${updated.name}'s preferences changed`;
      await Promise.all([rebalanceSchedule(updated.teamId, reason), teamChanged && rebalanceSchedule(emp.teamId, reason)]).catch(console.error);
    }
    return NextResponse.json({ ...updated, fixedDays: JSON.parse(updated.fixedDays || "[]"), ...(requested ? { message: "Spectator request sent. The super admin will review it." } : typeChanged && { message: TYPE_CHANGE_MESSAGES[updated.wfhType] }) });
  } catch {
    return NextResponse.json({ error: "Failed to update employee" }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const [actor, { id }] = await Promise.all([getActor(), params]);
    const [emp] = await db.select({ name: employees.name, teamId: employees.teamId, role: employees.role }).from(employees).where(eq(employees.id, id)).limit(1);
    if (!emp) return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    if (!actor?.canManage(emp.teamId) || (emp.role === "super_admin" && !actor.isSuperAdmin)) return deny();
    if (id === actor.id) return NextResponse.json({ error: "You can't delete your own account" }, { status: 400 });

    // Turso over HTTP doesn't enforce FK cascades, so dependents are removed explicitly
    await db.batch([
      db.delete(allocationEmployees).where(eq(allocationEmployees.employeeId, id)),
      db.delete(swapHistory).where(or(eq(swapHistory.fromEmployeeId, id), eq(swapHistory.toEmployeeId, id))),
      db.delete(swapRequests).where(or(eq(swapRequests.initiatorId, id), eq(swapRequests.targetId, id))),
      db.delete(dateAnnotations).where(eq(dateAnnotations.authorId, id)),
      db.delete(dayBumps).where(or(eq(dayBumps.employeeId, id), eq(dayBumps.forEmployeeId, id))),
      db.delete(notifications).where(eq(notifications.employeeId, id)),
      db.delete(employeeAway).where(eq(employeeAway.employeeId, id)),
      db.delete(spectatorAccess).where(eq(spectatorAccess.employeeId, id)),
      db.delete(pushSubscriptions).where(eq(pushSubscriptions.employeeId, id)),
      db.delete(employees).where(eq(employees.id, id)),
    ]);
    await rebalanceSchedule(emp.teamId, `${emp.name} left`).catch(console.error);
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Failed to delete employee" }, { status: 500 });
  }
}
