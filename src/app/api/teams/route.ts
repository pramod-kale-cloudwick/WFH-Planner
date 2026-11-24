import { NextRequest, NextResponse } from "next/server";
import { asc, count, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { employees, teams } from "@/lib/schema";
import { deny, getActor } from "@/lib/auth-utils";
import { cleanTeamName, teamNameTaken } from "@/lib/teams";

/** Team names with member counts; open to any signed-in user so onboarding can offer a pick. */
export async function GET() {
  try {
    if (!(await auth())?.user?.email) return deny("Unauthorized", 401);
    const rows = await db.select({ id: teams.id, name: teams.name, memberCount: count(employees.id) }).from(teams).leftJoin(employees, eq(employees.teamId, teams.id)).groupBy(teams.id).orderBy(asc(teams.name));
    return NextResponse.json(rows);
  } catch {
    return NextResponse.json({ error: "Failed to fetch teams" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!(await getActor())?.isSuperAdmin) return deny("Super admin access required");
    const name = cleanTeamName((await request.json()).name);
    if (name.length < 2) return NextResponse.json({ error: "Team name must be at least 2 characters" }, { status: 400 });
    if (await teamNameTaken(name)) return NextResponse.json({ error: "A team with this name already exists" }, { status: 409 });
    const [team] = await db.insert(teams).values({ id: nanoid(), name }).returning();
    return NextResponse.json(team, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to create team" }, { status: 500 });
  }
}
