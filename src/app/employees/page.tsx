"use client";

import { useEffect, useState, useCallback } from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { Header } from "@/components/header";
import { EmployeeForm } from "@/components/employee-form";
import { AwayDialog, awaySpan } from "@/components/away-dialog";
import { SpectatorAccess } from "@/components/spectator-access";
import { useAway, useMe, useTeams } from "@/lib/hooks";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, Trash2 } from "lucide-react";
import type { Employee, Role, WfhType } from "@/types";

const wfhTypeLabels: Record<WfhType, string> = { rotating: "Rotating", permanent_wfh: "Permanent WFH", permanent_wfo: "Permanent WFO", spectator: "Spectator" };
const ROLE_LABELS: Record<Role, string> = { super_admin: "Super admin", lead: "Lead", employee: "Employee" };
const wfhTypeColors: Record<WfhType, string> = { rotating: "bg-blue-500/20 text-blue-400", permanent_wfh: "bg-green-500/20 text-green-400", permanent_wfo: "bg-orange-500/20 text-orange-400", spectator: "bg-zinc-500/20 text-zinc-400" };

export default function EmployeesPage() {
  const { data: session } = useSession();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const { canManage: isAdmin, isSuperAdmin } = useMe();
  const { teams } = useTeams();
  const userEmail = session?.user?.email;
  const { away, mutate: mutateAway } = useAway();

  const fetchEmployees = useCallback(async () => {
    const res = await fetch("/api/employees");
    const data = await res.json();
    setEmployees(data);
    setLoading(false);
  }, []);

  useEffect(() => { fetchEmployees(); }, [fetchEmployees]);

  // Leads manage their team but never the super admin's record
  const canManage = (emp: Employee) => isAdmin && (isSuperAdmin || emp.role !== "super_admin");
  const canEdit = (emp: Employee) => canManage(emp) || emp.email === userEmail;
  const teamName = (id: string) => teams.find((t) => t.id === id)?.name ?? "Unknown team";

  const handleDelete = async (id: string, name: string) => {
    toast.warning(`Delete ${name}?`, {
      action: { label: "Delete", onClick: async () => {
        setDeletingId(id);
        try {
          const res = await fetch(`/api/employees/${id}`, { method: "DELETE" });
          if (!res.ok) { toast.error((await res.json()).error ?? "Failed to delete employee"); return; }
          await fetchEmployees();
          toast.success("Employee deleted");
        } catch { toast.error("Failed to delete employee"); } finally { setDeletingId(null); }
      }},
    });
  };

  const formatFixedDays = (days: string[]) => {
    if (!days || days.length === 0) return null;
    return days.map((d) => d.slice(0, 3).toUpperCase()).join(", ");
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 container mx-auto px-3 sm:px-4 py-4 sm:py-6">
        <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
          <div>
            <h1 className="text-2xl font-bold">Employees</h1>
            <p className="text-muted-foreground">{isAdmin ? "Manage team members and their WFH preferences" : "View team members and edit your profile"}</p>
          </div>
          {isAdmin && <EmployeeForm onSuccess={fetchEmployees} />}
        </div>
        {loading ? (
          <div className="text-center py-12 text-muted-foreground">Loading...</div>
        ) : employees.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">No employees yet. Add your first team member.</div>
        ) : (
          <div className="border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Designation</TableHead>
                  <TableHead>WFH Type</TableHead>
                  <TableHead>Fixed Days</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-24">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {employees.map((emp) => { const periods = away.filter((p) => p.employeeId === emp.id); return (
                  <TableRow key={emp.id} className={`transition-colors duration-200 ${emp.email === userEmail ? "bg-primary/5" : ""}`}>
                    <TableCell className="font-medium">{emp.name} {emp.email === userEmail && <Badge variant="outline" className="ml-2 text-xs">You</Badge>}{emp.role !== "employee" && <Badge variant="secondary" className="ml-2 text-xs">{ROLE_LABELS[emp.role]}</Badge>}</TableCell>
                    <TableCell>{emp.designation}</TableCell>
                    <TableCell>
                      <Badge variant="secondary" className={wfhTypeColors[emp.wfhType]}>{wfhTypeLabels[emp.wfhType]}</Badge>
                      {emp.spectatorRequested && (
                        <div className="mt-1 flex items-center gap-1">
                          <Badge variant="outline" className="border-dashed text-zinc-400">Spectator requested</Badge>
                          {isSuperAdmin && <SpectatorAccess employee={emp} onDone={fetchEmployees} />}
                        </div>
                      )}
                      {emp.wfhType === "spectator" && (
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {emp.spectatorTeamIds?.length ? emp.spectatorTeamIds.map((id) => <Badge key={id} variant="outline" className="text-[10px]">{teamName(id)}</Badge>) : <span className="text-xs text-muted-foreground">No team access</span>}
                          {isSuperAdmin && <SpectatorAccess employee={emp} onDone={fetchEmployees} />}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      {formatFixedDays(emp.fixedDays) ? (
                        emp.wfhType !== "permanent_wfh"
                          ? <Badge variant="outline" className="bg-green-500/20 text-green-400" title="Fixed WFH days">WFH: {formatFixedDays(emp.fixedDays)}</Badge>
                          : <Badge variant="outline" className="bg-purple-500/20 text-purple-400" title="Fixed office days">{formatFixedDays(emp.fixedDays)}</Badge>
                      ) : (
                        <span className="text-muted-foreground text-sm">-</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={emp.isActive ? "default" : "secondary"}>{emp.isActive ? "Active" : "Inactive"}</Badge>
                      {periods[0] && <Badge variant="outline" className="ml-2 bg-amber-500/20 text-amber-400">Away {awaySpan(periods[0])}</Badge>}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        {canEdit(emp) && <EmployeeForm onSuccess={fetchEmployees} initialData={emp} mode="inline" isSelfEdit={emp.email === userEmail} />}
                        {canManage(emp) && emp.isActive && emp.wfhType !== "spectator" && <AwayDialog employee={emp} periods={periods} onChange={() => mutateAway()} />}
                        {canManage(emp) && emp.email !== userEmail && (
                          <Button variant="ghost" size="icon" disabled={deletingId === emp.id} onClick={() => handleDelete(emp.id, emp.name)} className="h-8 w-8 text-destructive hover:text-destructive">
                            {deletingId === emp.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ); })}
              </TableBody>
            </Table>
          </div>
        )}
      </main>
    </div>
  );
}
