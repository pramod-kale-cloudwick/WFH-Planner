import { NextRequest, NextResponse } from "next/server";
import { addWeeks, format, startOfWeek } from "date-fns";
import { and, eq, inArray } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "@/lib/db";
import { allocationEmployees, employees, notifications, spectatorAccess, teams, weekAllocations } from "@/lib/schema";
import { pushToEmployees } from "@/lib/push";
import { workWeek } from "@/lib/utils";

/** Friday digest (Vercel Cron): tells every team member + spectator who's on the rotation WFH week next week, in-app and via push. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const weekStart = format(addWeeks(startOfWeek(new Date(), { weekStartsOn: 0 }), 1), "yyyy-MM-dd"), { range } = workWeek(weekStart);
    const wfh = await db.select({ teamId: weekAllocations.teamId, id: employees.id, name: employees.name }).from(weekAllocations)
      .innerJoin(allocationEmployees, eq(allocationEmployees.allocationId, weekAllocations.id)).innerJoin(employees, eq(employees.id, allocationEmployees.employeeId))
      .where(eq(weekAllocations.weekStart, weekStart));
    const teamIds = [...new Set(wfh.flatMap((w) => w.teamId ?? []))];
    if (!teamIds.length) return NextResponse.json({ weekStart, teams: 0, sent: 0 });

    const [teamRows, members, spectators] = await Promise.all([
      db.select({ id: teams.id, name: teams.name }).from(teams).where(inArray(teams.id, teamIds)),
      db.select({ id: employees.id, teamId: employees.teamId }).from(employees).where(and(eq(employees.isActive, true), inArray(employees.teamId, teamIds))),
      db.select({ id: employees.id, teamId: spectatorAccess.teamId }).from(spectatorAccess).innerJoin(employees, eq(employees.id, spectatorAccess.employeeId)).where(and(eq(employees.isActive, true), inArray(spectatorAccess.teamId, teamIds))),
    ]);

    let sent = 0;
    const inbox: (typeof notifications.$inferInsert)[] = [];
    for (const team of teamRows) {
      const home = wfh.filter((w) => w.teamId === team.id).sort((a, b) => a.name.localeCompare(b.name)), homeIds = new Set(home.map((h) => h.id));
      const watchers = new Set(spectators.filter((s) => s.teamId === team.id).map((s) => s.id));
      const recipients = [...new Set([...members.filter((m) => m.teamId === team.id).map((m) => m.id), ...watchers])];
      const bodyFor = (id: string) => {
        const others = home.filter((h) => h.id !== id).map((h) => h.name).join(", ");
        const text = homeIds.has(id) ? `You're WFH next week.${others ? ` Also home: ${others}.` : ""}` : `WFH next week: ${others}.`;
        return watchers.has(id) ? `${team.name} · ${text}` : text;
      };
      recipients.forEach((employeeId) => inbox.push({ id: nanoid(), employeeId, message: `Next week (${range}). ${bodyFor(employeeId)}` }));
      sent += (await pushToEmployees(recipients, (id) => ({ title: `Next week's WFH · ${range}`, body: bodyFor(id), url: "/", tag: `digest-${team.id}-${weekStart}` }))).sent;
    }
    if (inbox.length) await db.insert(notifications).values(inbox);
    return NextResponse.json({ weekStart, teams: teamRows.length, notified: inbox.length, sent });
  } catch (e) {
    console.error("weekly-digest failed", e);
    return NextResponse.json({ error: "Digest failed" }, { status: 500 });
  }
}
