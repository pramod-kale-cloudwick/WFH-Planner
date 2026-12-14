"use client";

// Libraries
import { createContext, Fragment, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useSWRConfig } from "swr";

type AccessActions = { switchTeam: (teamId: string) => Promise<void>; setSuperAdminMode: (on: boolean) => Promise<void> };
const AccessContext = createContext<AccessActions>({ switchTeam: async () => {}, setSuperAdminMode: async () => {} });

/** Owns access switches (team in view, super admin mode): the server stores the pick in a cookie, then all cached data is dropped and pages remount to refetch. */
export function TeamProvider({ children }: { children: ReactNode }) {
  const { mutate } = useSWRConfig();
  const [epoch, setEpoch] = useState(0);
  const update = useCallback(async (method: "POST" | "PATCH", body: object, fallback: string) => {
    const res = await fetch("/api/me", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error((await res.json()).error ?? fallback);
    await mutate(() => true, undefined, { revalidate: false });
    setEpoch((e) => e + 1);
  }, [mutate]);
  const actions = useMemo<AccessActions>(() => ({
    switchTeam: (teamId) => update("POST", { teamId }, "Failed to switch team"),
    setSuperAdminMode: (on) => update("PATCH", { superAdminMode: on }, "Failed to switch mode"),
  }), [update]);
  return <AccessContext.Provider value={actions}><Fragment key={epoch}>{children}</Fragment></AccessContext.Provider>;
}

export const useSwitchTeam = () => useContext(AccessContext).switchTeam;
export const useSetSuperAdminMode = () => useContext(AccessContext).setSuperAdminMode;
