import "next-auth";
import type { Role } from "@/types";

declare module "next-auth" {
  interface User {
    role?: Role;
    teamId?: string | null;
    isOnboarded?: boolean;
  }
  interface Session {
    user: User & { id: string; role: Role; teamId: string | null; isOnboarded: boolean };
  }
}
