import { sqliteTable, text, integer, primaryKey, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { relations } from "drizzle-orm";

// NextAuth required tables
export const users = sqliteTable("user", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text("name"),
  email: text("email").unique(),
  emailVerified: integer("emailVerified", { mode: "timestamp_ms" }),
  image: text("image"),
});

export const accounts = sqliteTable("account", {
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: text("type").notNull(),
  provider: text("provider").notNull(),
  providerAccountId: text("providerAccountId").notNull(),
  refresh_token: text("refresh_token"),
  access_token: text("access_token"),
  expires_at: integer("expires_at"),
  token_type: text("token_type"),
  scope: text("scope"),
  id_token: text("id_token"),
  session_state: text("session_state"),
}, (account) => [primaryKey({ columns: [account.provider, account.providerAccountId] })]);

export const sessions = sqliteTable("session", {
  sessionToken: text("sessionToken").primaryKey(),
  userId: text("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  expires: integer("expires", { mode: "timestamp_ms" }).notNull(),
});

export const verificationTokens = sqliteTable("verificationToken", {
  identifier: text("identifier").notNull(),
  token: text("token").notNull(),
  expires: integer("expires", { mode: "timestamp_ms" }).notNull(),
}, (vt) => [primaryKey({ columns: [vt.identifier, vt.token] })]);

// App tables
export const teams = sqliteTable("teams", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
});

export const employees = sqliteTable("employees", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email"),
  designation: text("designation").notNull(),
  wfhType: text("wfh_type", { enum: ["rotating", "permanent_wfh", "permanent_wfo", "spectator"] }).notNull().default("rotating"),
  fixedDays: text("fixed_days").default("[]"),
  rotationOrder: integer("rotation_order").notNull().default(0),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  spectatorRequested: integer("spectator_requested", { mode: "boolean" }).notNull().default(false),
  color: text("color"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  teamId: text("team_id").references(() => teams.id),
  role: text("role", { enum: ["super_admin", "lead", "employee"] }).notNull().default("employee"),
}, (t) => [index("employees_team_idx").on(t.teamId)]);

// Teams a spectator may view; granted by the super admin only
export const spectatorAccess = sqliteTable("spectator_access", {
  employeeId: text("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" }),
  teamId: text("team_id").notNull().references(() => teams.id, { onDelete: "cascade" }),
}, (t) => [primaryKey({ columns: [t.employeeId, t.teamId] })]);

export const weekAllocations = sqliteTable("week_allocations", {
  id: text("id").primaryKey(),
  weekStart: text("week_start").notNull(),
  weekEnd: text("week_end").notNull(),
  weekNumber: integer("week_number").notNull(),
  isOverride: integer("is_override", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  teamId: text("team_id").references(() => teams.id),
}, (t) => [index("week_allocations_team_week_idx").on(t.teamId, t.weekStart)]);

export const allocationEmployees = sqliteTable("allocation_employees", {
  id: text("id").primaryKey(),
  allocationId: text("allocation_id").notNull().references(() => weekAllocations.id, { onDelete: "cascade" }),
  employeeId: text("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" }),
});

export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  availableSeats: integer("available_seats").notNull().default(8),
  wfhPerWeek: integer("wfh_per_week").notNull().default(2),
  weekCycleLength: integer("week_cycle_length").notNull().default(5),
  teamId: text("team_id").references(() => teams.id),
}, (t) => [uniqueIndex("settings_team_unique").on(t.teamId)]);

export const swapHistory = sqliteTable("swap_history", {
  id: text("id").primaryKey(),
  allocationId: text("allocation_id").notNull().references(() => weekAllocations.id, { onDelete: "cascade" }),
  fromEmployeeId: text("from_employee_id").notNull().references(() => employees.id, { onDelete: "cascade" }),
  toEmployeeId: text("to_employee_id").notNull().references(() => employees.id, { onDelete: "cascade" }),
  swappedAt: integer("swapped_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
});

// One-day WFH given to an in-office employee so a permanent-WFH employee can use a fixed office day
export const dayBumps = sqliteTable("day_bumps", {
  id: text("id").primaryKey(),
  allocationId: text("allocation_id").notNull().references(() => weekAllocations.id, { onDelete: "cascade" }),
  date: text("date").notNull(),
  employeeId: text("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" }),
  forEmployeeId: text("for_employee_id").references(() => employees.id, { onDelete: "set null" }),
});

// Leave/away span in whole weeks (Sunday keys, inclusive); rotation is kept, WFH turns inside lapse and the freed seat pulls one WFH person back to office
export const employeeAway = sqliteTable("employee_away", {
  id: text("id").primaryKey(),
  employeeId: text("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" }),
  fromWeek: text("from_week").notNull(),
  toWeek: text("to_week").notNull(),
  reason: text("reason"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
}, (t) => [index("employee_away_employee_idx").on(t.employeeId)]);

export const notifications = sqliteTable("notifications", {
  id: text("id").primaryKey(),
  employeeId: text("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" }),
  message: text("message").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
}, (t) => [index("notifications_employee_idx").on(t.employeeId, t.createdAt)]);

// Web Push endpoints per device; one employee can have many
export const pushSubscriptions = sqliteTable("push_subscriptions", {
  endpoint: text("endpoint").primaryKey(),
  employeeId: text("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" }),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
}, (t) => [index("push_subscriptions_employee_idx").on(t.employeeId)]);

export const feedback = sqliteTable("feedback", {
  id: text("id").primaryKey(),
  employeeId: text("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" }),
  type: text("type", { enum: ["feedback", "feature", "bug"] }).notNull(),
  message: text("message").notNull(),
  status: text("status", { enum: ["open", "resolved"] }).notNull().default("open"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
}, (t) => [index("feedback_employee_idx").on(t.employeeId, t.createdAt)]);

export const dateAnnotations = sqliteTable("date_annotations", {
  id: text("id").primaryKey(),
  date: text("date").notNull(),
  message: text("message").notNull(),
  authorId: text("author_id").notNull().references(() => employees.id, { onDelete: "cascade" }),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  teamId: text("team_id").references(() => teams.id),
}, (t) => [index("date_annotations_team_idx").on(t.teamId, t.date)]);

export const swapRequests = sqliteTable("swap_requests", {
  id: text("id").primaryKey(),
  initiatorId: text("initiator_id").notNull().references(() => employees.id, { onDelete: "cascade" }),
  targetId: text("target_id").notNull().references(() => employees.id, { onDelete: "cascade" }),
  initiatorAllocationId: text("initiator_allocation_id").notNull().references(() => weekAllocations.id, { onDelete: "cascade" }),
  targetAllocationId: text("target_allocation_id").notNull().references(() => weekAllocations.id, { onDelete: "cascade" }),
  status: text("status", { enum: ["pending_target", "pending_admin", "approved", "rejected"] }).notNull().default("pending_target"),
  rejectedBy: text("rejected_by"),
  createdAt: integer("created_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
});

// Relations
export const employeesRelations = relations(employees, ({ many }) => ({
  allocations: many(allocationEmployees),
}));

export const weekAllocationsRelations = relations(weekAllocations, ({ many }) => ({
  employees: many(allocationEmployees),
}));

export const allocationEmployeesRelations = relations(allocationEmployees, ({ one }) => ({
  allocation: one(weekAllocations, { fields: [allocationEmployees.allocationId], references: [weekAllocations.id] }),
  employee: one(employees, { fields: [allocationEmployees.employeeId], references: [employees.id] }),
}));
