import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { employees, notifications, teams } from "@/lib/schema";
import { eq, max } from "drizzle-orm";
import { nanoid } from "nanoid";
import { managerIds } from "@/lib/auth-utils";
import { firstError, validateEmployee, WFH_TYPE_LABELS } from "@/lib/employee-validation";
import { cleanTeamName, validTeamIds } from "@/lib/teams";

const ALL_COLORS = ["#3B82F6", "#10B981", "#8B5CF6", "#F97316", "#EC4899", "#06B6D4", "#EAB308", "#EF4444", "#6366F1", "#14B8A6", "#F59E0B", "#84CC16"];

function getUniqueColor(usedColors: string[]): string {
  const available = ALL_COLORS.filter((c) => !usedColors.includes(c));
  if (available.length === 0) return ALL_COLORS[Math.floor(Math.random() * ALL_COLORS.length)];
  return available[Math.floor(Math.random() * available.length)];
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const existing = await db.select().from(employees).where(eq(employees.email, session.user.email)).limit(1);
    if (existing.length > 0) return NextResponse.json({ error: "Already onboarded" }, { status: 400 });

    const body = await request.json();
    const { errors, data, valid } = validateEmployee({ ...body, email: undefined });
    if (!valid) return NextResponse.json({ error: firstError(errors), errors }, { status: 400 });
    // The very first user bootstraps the first team by name; everyone after picks an existing one
    const [existingTeam] = await db.select({ id: teams.id }).from(teams).limit(1), teamName = cleanTeamName(body.teamName);
    const [pickedTeam] = await validTeamIds([body.teamId]);
    if (existingTeam ? !pickedTeam : !teamName) return NextResponse.json({ error: existingTeam ? "Pick your team" : "Name your team", errors: { team: "Required" } }, { status: 400 });
    const teamId = pickedTeam ?? nanoid();
    if (!existingTeam) await db.insert(teams).values({ id: teamId, name: teamName });
    const { name, designation, fixedDays, color } = data as Required<typeof data>;
    // Spectator needs admin approval; until then they rotate like everyone else
    const spectatorRequested = data.wfhType === "spectator", wfhType = spectatorRequested ? "rotating" : data.wfhType!;

    const [superAdmin] = await db.select({ id: employees.id }).from(employees).where(eq(employees.role, "super_admin")).limit(1);
    const isFirstUser = !superAdmin, admins = await managerIds(teamId, { superOnly: spectatorRequested });
    const maxOrderResult = await db.select({ maxOrder: max(employees.rotationOrder) }).from(employees);
    const nextOrder = (maxOrderResult[0]?.maxOrder ?? -1) + 1;

    // Get used colors for unique assignment
    const allEmps = await db.select({ color: employees.color }).from(employees).where(eq(employees.teamId, teamId));
    const usedColors = allEmps.map((e) => e.color).filter(Boolean) as string[];
    const assignedColor = color || getUniqueColor(usedColors);

    const newEmployee = await db.insert(employees).values({
      id: nanoid(),
      name,
      email: session.user.email,
      designation,
      wfhType,
      fixedDays: JSON.stringify(fixedDays),
      rotationOrder: nextOrder,
      isActive: true,
      role: isFirstUser ? "super_admin" : "employee",
      teamId,
      spectatorRequested,
      color: assignedColor,
    }).returning();

    // Re-planning is left to an admin so back-to-back onboardings don't each reshuffle the schedule
    if (admins.length) await db.insert(notifications).values(admins.map((employeeId) => ({ id: nanoid(), employeeId, message: spectatorRequested ? `${name} joined and requested Spectator access. Approve or reject it from Employees.` : `${name} joined the team (${WFH_TYPE_LABELS[wfhType]}). Click Generate Schedule to include them.` })));
    return NextResponse.json({ ...newEmployee[0], fixedDays: JSON.parse(newEmployee[0].fixedDays || "[]"), isFirstUser }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to complete onboarding" }, { status: 500 });
  }
}
