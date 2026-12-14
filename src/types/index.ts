export type WfhType = "rotating" | "permanent_wfh" | "permanent_wfo" | "spectator";
export type PlanType = Exclude<WfhType, "spectator">;
export type WeekDay = "monday" | "tuesday" | "wednesday" | "thursday" | "friday";
export type FixedDays = WeekDay[];
export type Role = "super_admin" | "lead" | "employee";

export interface Team {
  id: string;
  name: string;
  memberCount?: number;
}

/** Caller's access for the team currently in view (`/api/me`). */
export interface Me {
  employeeId: string;
  role: Role;
  teamId: string | null;
  viewTeamId: string | null;
  teams: Team[];
  canManage: boolean;
  isSuperAdmin: boolean;
  /** Real DB role is super admin, even while acting as an employee (`isSuperAdmin` false). */
  hasSuperAdminRole: boolean;
}

export interface Employee {
  id: string;
  name: string;
  email?: string;
  designation: string;
  wfhType: WfhType;
  fixedDays: FixedDays;
  rotationOrder: number;
  isActive: boolean;
  role: Role;
  teamId: string | null;
  spectatorRequested?: boolean;
  spectatorTeamIds?: string[];
  color?: string;
  createdAt: Date;
}

export interface SwapInfo {
  fromName: string;
  toName: string;
}

export interface WeekAllocation {
  id: string;
  weekStart: Date;
  weekEnd: Date;
  weekNumber: number;
  isOverride: boolean;
  createdAt: Date;
  employees: Employee[];
  swaps?: SwapInfo[];
  bumps?: DayBump[];
  away?: Employee[];
}

export interface AwayPeriod {
  id: string;
  employeeId: string;
  fromWeek: string;
  toWeek: string;
  reason?: string;
}

export interface DayBump {
  date: string;
  employee: Employee;
  forId?: string;
  forName?: string;
}

export interface ScheduleNotification {
  id: string;
  message: string;
  createdAt: Date;
}

export interface Settings {
  id: number;
  availableSeats: number;
  wfhPerWeek: number;
  weekCycleLength: number;
}

export interface Admin {
  id: string;
  email: string;
  name: string;
  image?: string;
}

export interface WeekCardData {
  weekStart: Date;
  weekEnd: Date;
  weekNumber: number;
  wfhEmployees: Employee[];
  wfoCount: number;
  isOverride: boolean;
}

export interface DateAnnotation {
  id: string;
  date: string;
  message: string;
  authorId: string;
  authorName: string;
  createdAt: Date;
}

export type FeedbackType = "feedback" | "feature" | "bug";

export interface Feedback {
  id: string;
  employeeId: string;
  authorName: string | null;
  type: FeedbackType;
  message: string;
  status: "open" | "resolved";
  createdAt: Date;
}

export type SwapRequestStatus = "pending_target" | "pending_admin" | "approved" | "rejected";

export interface SwapRequest {
  id: string;
  initiatorId: string;
  targetId: string;
  initiatorAllocationId: string;
  targetAllocationId: string;
  status: SwapRequestStatus;
  rejectedBy?: string;
  createdAt: Date;
  updatedAt: Date;
  initiatorName?: string;
  targetName?: string;
  initiatorWeek?: { weekNumber: number; weekStart: string; weekEnd: string };
  targetWeek?: { weekNumber: number; weekStart: string; weekEnd: string };
}
