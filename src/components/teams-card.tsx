"use client";

// Libraries
import { useState } from "react";
import { toast } from "sonner";
import { Check, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";

// Components
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

// Methods / Hooks / Constants / Styles
import { useMe, useTeams } from "@/lib/hooks";
import { LIMITS } from "@/lib/employee-validation";

/** Super admin: create, rename and delete (empty) teams. */
export function TeamsCard() {
  const { teams, mutate } = useTeams();
  const { mutate: refreshMe } = useMe();
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const call = async (key: string, url: string, method: string, body?: object) => {
    setBusy(key);
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
      if (!res.ok) { toast.error((await res.json()).error ?? "Request failed"); return false; }
      await Promise.all([mutate(), refreshMe()]);
      return true;
    } catch { toast.error("Request failed"); return false; } finally { setBusy(null); }
  };
  const create = async () => { if (await call("new", "/api/teams", "POST", { name: newName })) { setNewName(""); toast.success("Team created"); } };
  const rename = async () => { if (editing && (await call(editing.id, `/api/teams/${editing.id}`, "PATCH", { name: editing.name }))) { setEditing(null); toast.success("Team renamed"); } };
  const remove = (id: string, name: string) => toast.warning(`Delete ${name}?`, { action: { label: "Delete", onClick: async () => { if (await call(id, `/api/teams/${id}`, "DELETE")) toast.success("Team deleted"); } } });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Teams</CardTitle>
        <CardDescription>Each team has its own seats, rotation and schedule. Only empty teams can be deleted.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {teams.map((t) => (
          <div key={t.id} className="flex items-center gap-2">
            {editing?.id === t.id ? (
              <>
                <Input value={editing.name} maxLength={LIMITS.team} onChange={(e) => setEditing({ id: t.id, name: e.target.value })} onKeyDown={(e) => e.key === "Enter" && rename()} className="h-8" autoFocus />
                <Button size="icon" variant="ghost" className="h-8 w-8" disabled={busy === t.id} onClick={rename} aria-label="Save name"><Check className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setEditing(null)} aria-label="Cancel"><X className="h-4 w-4" /></Button>
              </>
            ) : (
              <>
                <span className="flex-1 text-sm font-medium">{t.name}</span>
                <span className="text-xs text-muted-foreground">{t.memberCount ?? 0} members</span>
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setEditing({ id: t.id, name: t.name })} aria-label={`Rename ${t.name}`}><Pencil className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive hover:text-destructive" disabled={busy === t.id || !!t.memberCount} title={t.memberCount ? "Move members out first" : undefined} onClick={() => remove(t.id, t.name)} aria-label={`Delete ${t.name}`}>
                  {busy === t.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                </Button>
              </>
            )}
          </div>
        ))}
        <div className="flex gap-2 pt-2">
          <Input placeholder="New team name" value={newName} maxLength={LIMITS.team} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && newName.trim() && create()} className="h-9" />
          <Button onClick={create} disabled={busy === "new" || newName.trim().length < 2}><Plus className="h-4 w-4 mr-1" />Add</Button>
        </div>
      </CardContent>
    </Card>
  );
}
