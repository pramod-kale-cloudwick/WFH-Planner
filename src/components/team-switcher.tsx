"use client";

// Libraries
import { useState } from "react";
import { toast } from "sonner";
import { Users2 } from "lucide-react";

// Components
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// Methods / Hooks / Constants / Styles
import { useSwitchTeam } from "@/components/team-provider";
import { useMe } from "@/lib/hooks";

/** Picker for users who can view several teams (super admin, multi-team spectators); a plain label otherwise. */
export function TeamSwitcher() {
  const { me } = useMe();
  const switchTeam = useSwitchTeam();
  const [busy, setBusy] = useState(false);
  if (!me?.teams.length) return null;
  const current = me.teams.find((t) => t.id === me.viewTeamId);

  if (me.teams.length === 1) return <Badge variant="outline" className="gap-1 text-xs"><Users2 className="h-3 w-3" />{current?.name}</Badge>;
  const onPick = async (teamId: string) => {
    if (teamId === me.viewTeamId) return;
    setBusy(true);
    try { await switchTeam(teamId); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Select value={me.viewTeamId ?? ""} onValueChange={(v) => v && onPick(v as string)} disabled={busy}>
      <SelectTrigger size="sm" aria-label="Team in view" className="min-w-32"><Users2 className="h-3.5 w-3.5" /><SelectValue>{current?.name ?? "Pick team"}</SelectValue></SelectTrigger>
      <SelectContent>{me.teams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
    </Select>
  );
}
