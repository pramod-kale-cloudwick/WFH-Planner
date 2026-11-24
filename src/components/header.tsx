"use client";

import { useEffect, useState, useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { format, formatDistanceToNow } from "date-fns";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { FeedbackDialog } from "@/components/feedback-dialog";
import { TeamSwitcher } from "@/components/team-switcher";
import { useTheme } from "next-themes";
import { Users, Settings, LogOut, Home, Bell, MessageCircle, History, ArrowRightLeft, CalendarClock, Compass, Moon, Sun } from "lucide-react";
import { useSwapRequests, useEmployees, useMe } from "@/lib/hooks";
import { startTour } from "@/lib/product-tour";
import type { DateAnnotation, ScheduleNotification, SwapRequest } from "@/types";

type BellItem = (DateAnnotation & { kind: "note" }) | (ScheduleNotification & { kind: "schedule" });
const noopSubscribe = () => () => {};

export function Header() {
  const { data: session } = useSession();
  const router = useRouter(), pathname = usePathname();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { employees } = useEmployees();
  const { requests: swapRequests } = useSwapRequests();
  const [notifications, setNotifications] = useState<BellItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const initials = session?.user?.name?.split(" ").map((n) => n[0]).join("").toUpperCase() || "U";
  const { canManage: isAdmin, isSuperAdmin } = useMe();
  const currentUser = employees.find((e) => e.email === session?.user?.email);
  const isDark = (resolvedTheme ?? theme) === "dark";

  // Count pending swap requests for current user
  const pendingSwapCount = swapRequests.filter((r: SwapRequest) => (r.status === "pending_target" && r.targetId === currentUser?.id) || (r.status === "pending_admin" && isAdmin)).length;

  const fetchNotifications = useCallback(async () => {
    try {
      const [notes, schedule] = await Promise.all([fetch("/api/annotations/recent").then((r) => r.json()), fetch("/api/notifications").then((r) => (r.ok ? r.json() : []))]);
      const data: BellItem[] = [...(notes as DateAnnotation[]).map((n) => ({ ...n, kind: "note" as const })), ...(schedule as ScheduleNotification[]).map((n) => ({ ...n, kind: "schedule" as const }))]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setNotifications(data);
      const lastSeen = localStorage.getItem("lastSeenNotification");
      setUnreadCount(lastSeen ? data.filter((n) => new Date(n.createdAt) > new Date(lastSeen)).length : data.length);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { fetchNotifications(); const interval = setInterval(fetchNotifications, 30000); return () => clearInterval(interval); }, [fetchNotifications]);

  const markAsRead = () => { localStorage.setItem("lastSeenNotification", new Date().toISOString()); setUnreadCount(0); };
  const handleTour = () => { if (pathname === "/") setTimeout(startTour, 200); else router.push("/?tour=1"); };

  return (
    <header className="border-b border-border bg-card">
      <div className="container mx-auto px-4 h-14 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <Link href="/" className="flex items-center gap-2 font-semibold text-lg transition-opacity duration-200 hover:opacity-80">
            <img src="/favicon.png" alt="WFH Planner" width={28} height={28} className="rounded transition-transform duration-200 hover:scale-110" />
            WFH Planner
          </Link>
          <nav className="flex items-center gap-1">
            <Link href="/" data-tour="nav-dashboard" className="inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-lg hover:bg-muted transition-all duration-200 active:scale-95">
              <Home className="h-4 w-4" />Dashboard
            </Link>
            <Link href="/employees" data-tour="nav-employees" className="inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-lg hover:bg-muted transition-all duration-200 active:scale-95">
              <Users className="h-4 w-4" />Employees
            </Link>
            <Link href="/settings" data-tour="nav-settings" className="inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-lg hover:bg-muted transition-all duration-200 active:scale-95">
              <Settings className="h-4 w-4" />Settings
            </Link>
            <Link href="/audit" data-tour="nav-audit" className="inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-lg hover:bg-muted transition-all duration-200 active:scale-95">
              <History className="h-4 w-4" />Audit
            </Link>
            <Link href="/swap-requests" data-tour="nav-swaps" className="inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-lg hover:bg-muted transition-all duration-200 active:scale-95 relative">
              <ArrowRightLeft className="h-4 w-4" />Swaps
              {pendingSwapCount > 0 && <Badge className="h-5 px-1.5 text-[10px] bg-yellow-500 text-yellow-950">{pendingSwapCount}</Badge>}
            </Link>
          </nav>
        </div>
        <div className="flex items-center gap-3">
          <TeamSwitcher />
          <FeedbackDialog isAdmin={isSuperAdmin} />
          <Popover onOpenChange={(open) => open && markAsRead()}>
            <PopoverTrigger data-tour="bell" className="relative p-2 rounded-full hover:bg-muted transition-colors">
              <Bell className="h-5 w-5 text-muted-foreground" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-primary text-[10px] font-medium text-primary-foreground flex items-center justify-center animate-pulse">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </PopoverTrigger>
            <PopoverContent className="w-80 p-0" align="end">
              <div className="p-3 border-b">
                <h4 className="text-sm font-semibold">Notifications</h4>
                <p className="text-xs text-muted-foreground">Schedule changes and calendar notes</p>
              </div>
              <div className="max-h-80 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="p-4 text-center text-sm text-muted-foreground">Nothing new</div>
                ) : (
                  notifications.map((n) => (
                    <div key={n.id} className="p-3 border-b last:border-0 hover:bg-muted/50 transition-colors">
                      <div className="flex items-start gap-2">
                        {n.kind === "schedule" ? <CalendarClock className="h-4 w-4 mt-0.5 text-primary shrink-0" /> : <MessageCircle className="h-4 w-4 mt-0.5 text-yellow-400 shrink-0" />}
                        <div className="flex-1 min-w-0">
                          <p className={n.kind === "schedule" ? "text-sm" : "text-sm truncate"}>{n.message}</p>
                          {n.kind === "note" && (
                            <div className="flex items-center gap-2 mt-1">
                              <span className="text-xs text-muted-foreground">{n.authorName}</span>
                              <span className="text-xs text-muted-foreground">•</span>
                              <span className="text-xs font-medium text-primary">{format(new Date(n.date), "MMM d")}</span>
                            </div>
                          )}
                          <p className="text-[10px] text-muted-foreground/70 mt-0.5">{formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}</p>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </PopoverContent>
          </Popover>

          <DropdownMenu>
            <DropdownMenuTrigger data-tour="profile" className="relative h-8 w-8 rounded-full focus:outline-none focus:ring-2 focus:ring-ring">
              <Avatar className="h-8 w-8">
                <AvatarImage src={session?.user?.image || ""} alt={session?.user?.name || ""} />
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56" align="end">
              <div className="flex items-center gap-2 p-2">
                <div className="flex flex-col space-y-1">
                  <p className="text-sm font-medium">{session?.user?.name}</p>
                  <p className="text-xs text-muted-foreground">{session?.user?.email}</p>
                </div>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleTour}>
                <Compass className="mr-2 h-4 w-4" />Take a tour
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => mounted && setTheme(isDark ? "light" : "dark")}>
                {mounted && isDark ? <Sun className="mr-2 h-4 w-4" /> : <Moon className="mr-2 h-4 w-4" />}
                {mounted && isDark ? "Light mode" : "Dark mode"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => signOut({ callbackUrl: "/login" })}>
                <LogOut className="mr-2 h-4 w-4" />Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
