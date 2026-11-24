import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { employees, spectatorAccess } from "@/lib/schema";
import { eq, inArray, max, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import { deny, getActor } from "@/lib/auth-utils";
import { firstError, validateEmployee } from "@/lib/employee-validation";
import { ASSIGNABLE_ROLES, replaceSpectatorAccess, validTeamIds } from "@/lib/teams";
import type { Role } from "@/types";

const ALL_COLORS = ["#3B82F6", "#10B981", "#8B5CF6", "#F97316", "#EC4899", "#06B6D4", "#EAB308", "#EF4444", "#6366F1", "#14B8A6", "#F59E0B", "#84CC16"];

function getUniqueColor(usedColors: string[]): string {
  const available = ALL_COLORS.filter((c) => !usedColors.includes(c));
  if (available.length === 0) return ALL_COLORS[Math.floor(Math.random() * ALL_COLORS.length)];
  return available[Math.floor(Math.random() * available.length)];
}

export async function GET() {
  try {
    const actor = await getActor();
    if (!actor) return deny("Unauthorized", 401);
    if (!actor.viewTeamId) return NextResponse.json([]);
    const rows = await db.select().from(employees).where(eq(employees.teamId, actor.viewTeamId)).orderBy(sql`lower(${employees.name})`);
    const spectatorIds = rows.filter((e) => e.wfhType === "spectator").map((e) => e.id);
    const access = spectatorIds.length ? await db.select().from(spectatorAccess).where(inArray(spectatorAccess.employeeId, spectatorIds)) : [];
    return NextResponse.json(rows.map((emp) => ({ ...emp, fixedDays: JSON.parse(emp.fixedDays || "[]"), ...(emp.wfhType === "spectator" && { spectatorTeamIds: access.filter((a) => a.employeeId === emp.id).map((a) => a.teamId) }) })));
  } catch {
    return NextResponse.json({ error: "Failed to fetch employees" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const actor = await getActor();
    if (!actor?.viewTeamId || !actor.canManage(actor.viewTeamId)) return deny();
    const body = await request.json();
    const { errors, data, valid } = validateEmployee(body);
    if (!valid) return NextResponse.json({ error: firstError(errors), errors }, { status: 400 });
    const { name, email, designation, wfhType, fixedDays, color } = data as Required<typeof data>;
    if (wfhType === "spectator" && !actor.isSuperAdmin) return NextResponse.json({ error: "Only the super admin can add spectators", errors: { wfhType: "Needs super admin" } }, { status: 403 });
    if (email && (await db.select({ id: employees.id }).from(employees).where(sql`lower(${employees.email}) = ${email}`).limit(1)).length) return NextResponse.json({ error: "An employee with this email already exists", errors: { email: "Email already in use" } }, { status: 409 });
    const [pickedTeam] = actor.isSuperAdmin ? await validTeamIds([body.teamId]) : [];
    const teamId = pickedTeam ?? actor.viewTeamId, role: Role = actor.isSuperAdmin && ASSIGNABLE_ROLES.includes(body.role) ? body.role : "employee";

    const maxOrderResult = await db.select({ maxOrder: max(employees.rotationOrder) }).from(employees);
    const nextOrder = (maxOrderResult[0]?.maxOrder ?? -1) + 1;

    // Get used colors for unique assignment
    const allEmps = await db.select({ color: employees.color }).from(employees).where(eq(employees.teamId, teamId));
    const usedColors = allEmps.map((e) => e.color).filter(Boolean) as string[];
    const assignedColor = color || getUniqueColor(usedColors);

    const id = nanoid();
    const [newEmployee] = await db.insert(employees).values({ id, name, email, designation, wfhType, fixedDays: JSON.stringify(fixedDays), rotationOrder: nextOrder, isActive: true, color: assignedColor, teamId, role }).returning();
    if (wfhType === "spectator") await db.batch(replaceSpectatorAccess(id, [teamId]));

    return NextResponse.json({ ...newEmployee, fixedDays: JSON.parse(newEmployee.fixedDays || "[]"), message: `Click Generate Schedule on the dashboard to include ${name}.` }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to create employee" }, { status: 500 });
  }
}
