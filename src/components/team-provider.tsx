"use client";

// Libraries
import { createContext, Fragment, useCallback, useContext, useState, type ReactNode } from "react";
import { useSWRConfig } from "swr";

const TeamSwitchContext = createContext<(teamId: string) => Promise<void>>(async () => {});

/** Owns team switching: the server stores the pick in a cookie, then all cached data is dropped and pages remount to refetch. */
export function TeamProvider({ children }: { children: ReactNode }) {
  const { mutate } = useSWRConfig();
  const [epoch, setEpoch] = useState(0);
  const switchTeam = useCallback(async (teamId: string) => {
    const res = await fetch("/api/me", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ teamId }) });
    if (!res.ok) throw new Error((await res.json()).error ?? "Failed to switch team");
    await mutate(() => true, undefined, { revalidate: false });
    setEpoch((e) => e + 1);
  }, [mutate]);
  return <TeamSwitchContext.Provider value={switchTeam}><Fragment key={epoch}>{children}</Fragment></TeamSwitchContext.Provider>;
}

export const useSwitchTeam = () => useContext(TeamSwitchContext);
