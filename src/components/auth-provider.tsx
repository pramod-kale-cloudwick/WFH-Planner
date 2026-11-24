"use client";

import { SessionProvider } from "next-auth/react";
import { TeamProvider } from "@/components/team-provider";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  return <SessionProvider><TeamProvider>{children}</TeamProvider></SessionProvider>;
}
