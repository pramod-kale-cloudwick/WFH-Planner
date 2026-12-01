"use client";

import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { Header } from "@/components/header";
import { TeamsCard } from "@/components/teams-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { RefreshCw, Save } from "lucide-react";
import type { Settings, Employee } from "@/types";
import { useMe } from "@/lib/hooks";

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const { canManage: isAdmin, isSuperAdmin } = useMe();

  const fetchData = useCallback(async () => {
    const [settingsRes, empRes] = await Promise.all([fetch("/api/settings"), fetch("/api/employees")]);
    const [settingsData, empData] = await Promise.all([settingsRes.json(), empRes.json()]);
    setSettings(settingsData);
    setEmployees(empData);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    await fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings) });
    setSaving(false);
    toast.success("Settings saved");
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      const res = await fetch("/api/allocations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ weeksCount: 20, mode: "reset" }) });
      if (!res.ok) { toast.error((await res.json()).error ?? "Failed to regenerate schedule"); return; }
      toast.success("Schedule rebuilt from this week");
    } catch { toast.error("Failed to regenerate schedule"); } finally { setRegenerating(false); }
  };

  const rotatingCount = employees.filter((e) => e.wfhType === "rotating" && e.isActive).length;
  const wfoCount = employees.filter((e) => e.wfhType === "permanent_wfo" && e.isActive).length;
  const rotatingSeats = settings ? Math.max(0, settings.availableSeats - wfoCount) : 0;
  const calculatedWfh = settings ? Math.max(0, rotatingCount - rotatingSeats) : 0;

  if (loading || !settings) return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 container mx-auto px-3 sm:px-4 py-4 sm:py-6">
        <div className="text-center py-12 text-muted-foreground">Loading...</div>
      </main>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 container mx-auto px-3 sm:px-4 py-4 sm:py-6 max-w-2xl">
        <div className="mb-6">
          <h1 className="text-2xl font-bold">Settings</h1>
          <p className="text-muted-foreground">{isAdmin ? "Configure WFH allocation parameters" : "View WFH allocation parameters (admin-only editing)"}</p>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Capacity Settings</CardTitle>
              <CardDescription>Configure office capacity and rotation cycle</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="seats">Available Office Seats</Label>
                  <Input id="seats" type="number" min={1} value={settings.availableSeats} onChange={(e) => setSettings({ ...settings, availableSeats: parseInt(e.target.value) || 1 })} disabled={!isAdmin} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cycle">Week Cycle Length</Label>
                  <Input id="cycle" type="number" min={1} max={10} value={settings.weekCycleLength} onChange={(e) => setSettings({ ...settings, weekCycleLength: parseInt(e.target.value) || 1 })} disabled={!isAdmin} />
                </div>
              </div>

              <Separator />

              <div className="grid grid-cols-3 gap-2 sm:gap-4 text-center">
                <div className="p-3 rounded-lg bg-muted">
                  <p className="text-2xl font-bold">{rotatingCount}</p>
                  <p className="text-xs text-muted-foreground">Rotating Employees</p>
                </div>
                <div className="p-3 rounded-lg bg-muted">
                  <p className="text-2xl font-bold">{settings.availableSeats}</p>
                  <p className="text-xs text-muted-foreground">Office Seats</p>
                </div>
                <div className="p-3 rounded-lg bg-primary/10 border border-primary/20">
                  <p className="text-2xl font-bold text-primary">{calculatedWfh}</p>
                  <p className="text-xs text-muted-foreground">WFH Per Week</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground text-center">WFH slots auto-calculated: Rotating Employees ({rotatingCount}) - (Seats ({settings.availableSeats}) - Permanent WFO ({wfoCount})) = {calculatedWfh}</p>
            </CardContent>
          </Card>

          {isAdmin && (
            <div className="flex flex-wrap gap-3 sm:gap-4">
              <Button onClick={handleSave} disabled={saving}><Save className="h-4 w-4 mr-2" />{saving ? "Saving..." : "Save Settings"}</Button>
              <AlertDialog>
                <AlertDialogTrigger disabled={regenerating} className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium border bg-background shadow-xs hover:bg-accent h-9 px-4 py-2 transition-all duration-200 disabled:pointer-events-none disabled:opacity-50">
                  <RefreshCw className={`h-4 w-4 ${regenerating ? "animate-spin" : ""}`} />{regenerating ? "Regenerating..." : "Regenerate Schedule"}
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Discard and rebuild from this week?</AlertDialogTitle>
                    <AlertDialogDescription>Every week from the current week onward is thrown away, including swaps, admin edits and pending swap requests, then rebuilt fresh. This week can change mid-week; past weeks stay as is. Affected people are notified.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleRegenerate}>Discard & rebuild</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          )}

          {isSuperAdmin && <TeamsCard />}

          <Card>
            <CardHeader>
              <CardTitle>How It Works</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground space-y-2">
              <p><strong>WFH slots</strong> = rotating employees minus seats left after permanent WFO employees.</p>
              <p><strong>Rotating employees</strong> cycle alphabetically; whoever was home least recently goes next. New joiners slot in by name.</p>
              <p><strong>Permanent WFH/WFO</strong> employees are excluded from rotation. Permanent WFH people can have fixed office days.</p>
              <p><strong>Fixed WFH days</strong> (rotating and permanent WFO) keep someone home on those days every week. They never reduce how many rotating people get their WFH week.</p>
              <p><strong>Fixed office days</strong> of permanent WFH people are honoured; if seats overflow, an in-office colleague gets that single day as WFH.</p>
              <p><strong>Auto-adjust</strong> re-plans from the week after next when people join, leave, change type or seats change. Affected people are notified.</p>
              <p><strong>Swaps and admin edits</strong> lock that week so re-plans keep them.</p>
              <p><strong>Generate Schedule</strong> (dashboard) extends the plan: starts next week on a fresh setup, else from the week after next, keeping locked weeks. <strong>Regenerate Schedule</strong> (here) discards everything from the current week on and rebuilds.</p>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
