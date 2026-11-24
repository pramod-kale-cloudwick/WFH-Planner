"use client";

// Libraries
import { useState } from "react";
import { toast } from "sonner";
import { Eye, Loader2 } from "lucide-react";

// Components
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

// Methods / Hooks / Constants / Styles
import { useTeams } from "@/lib/hooks";
import type { Employee } from "@/types";

/** Super admin picks which teams a spectator may view: approves a pending request, or edits an existing spectator's access. */
export function SpectatorAccess({ employee, onDone }: { employee: Employee; onDone: () => void }) {
  const pending = !!employee.spectatorRequested;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const { teams } = useTeams(open);

  const onOpenChange = (o: boolean) => { if (o) setPicked(employee.spectatorTeamIds ?? (employee.teamId ? [employee.teamId] : [])); setOpen(o); };
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((t) => t !== id) : [...p, id]));
  const submit = async (approve: boolean) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/employees/${employee.id}/spectator`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approve, teamIds: picked }) });
      if (!res.ok) { toast.error((await res.json()).error ?? "Failed to update access"); return; }
      toast.success(!pending ? `Updated ${employee.name}'s access` : approve ? `${employee.name} is now a spectator` : `Declined ${employee.name}'s Spectator request`);
      setOpen(false);
      onDone();
    } catch { toast.error("Failed to update access"); } finally { setBusy(false); }
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger className="inline-flex h-6 items-center gap-1 rounded-md border px-2 text-xs hover:bg-accent transition-colors">
        <Eye className="h-3 w-3" />{pending ? "Review" : "Access"}
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-3" align="start">
        <div>
          <p className="text-sm font-medium">{pending ? "Approve spectator" : "Spectator access"}</p>
          <p className="text-xs text-muted-foreground">{employee.name} can view only the teams picked here.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {teams.map((t) => <Badge key={t.id} variant={picked.includes(t.id) ? "default" : "outline"} className="cursor-pointer select-none" onClick={() => toggle(t.id)}>{t.name}</Badge>)}
        </div>
        <div className="flex justify-end gap-2">
          {pending && <Button size="sm" variant="ghost" disabled={busy} onClick={() => submit(false)}>Reject</Button>}
          <Button size="sm" disabled={busy || !picked.length} onClick={() => submit(true)}>{busy && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}{pending ? "Approve" : "Save"}</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
