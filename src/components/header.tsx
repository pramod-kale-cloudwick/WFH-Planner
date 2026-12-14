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
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { FeedbackDialog } from "@/components/feedback-dialog";
import { TeamSwitcher } from "@/components/team-switcher";
import { useSetSuperAdminMode } from "@/components/team-provider";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Users, Settings, LogOut, Home, Bell, BellOff, BellRing, MessageCircle, History, ArrowRightLeft, CalendarClock, Compass, Moon, Sun, Menu, ShieldCheck, ShieldOff } from "lucide-react";
import { useSwapRequests, useEmployees, useMe } from "@/lib/hooks";
import { usePushNotifications } from "@/lib/use-push";
import { startTour } from "@/lib/product-tour";
import { cn } from "@/lib/utils";
import type { DateAnnotation, ScheduleNotification, SwapRequest } from "@/types";

type BellItem = (DateAnnotation & { kind: "note" }) | (ScheduleNotification & { kind: "schedule" });
const noopSubscribe = () => () => {};
const NAV = [
  { href: "/", label: "Dashboard", Icon: Home, tour: "nav-dashboard" },
  { href: "/employees", label: "Employees", Icon: Users, tour: "nav-employees" },
  { href: "/settings", label: "Settings", Icon: Settings, tour: "nav-settings" },
  { href: "/audit", label: "Audit", Icon: History, tour: "nav-audit" },
  { href: "/swap-requests", label: "Swaps", Icon: ArrowRightLeft, tour: "nav-swaps" },
] as const;
const PUSH_HINTS = { "ios-install": "On iPhone, tap Share → Add to Home Screen, then open the app to turn on alerts.", denied: "Notifications are blocked. Allow them for this site in browser settings." } as const;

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
  const { me, canManage: isAdmin, isSuperAdmin } = useMe();
  const setSuperAdminMode = useSetSuperAdminMode(), [modeBusy, setModeBusy] = useState(false);
  const currentUser = employees.find((e) => e.email === session?.user?.email);
  const isDark = (resolvedTheme ?? theme) === "dark";
  const push = usePushNotifications();
  const [menuOpen, setMenuOpen] = useState(false);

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
  const handlePush = async () => {
    if (push.state === "ios-install" || push.state === "denied") return toast.info(PUSH_HINTS[push.state], { duration: 8000 });
    const wasOn = push.state === "on";
    try { await push.toggle(); toast.success(wasOn ? "Friday WFH alerts turned off" : "You'll get next week's WFH list every Friday"); } catch { toast.error("Couldn't update notifications"); }
  };
  const handleAdminMode = async () => {
    setModeBusy(true);
    try { await setSuperAdminMode(!isSuperAdmin); toast.success(isSuperAdmin ? "Acting as an employee. Admin powers are off." : "Super admin mode is on"); } catch (e) { toast.error((e as Error).message); } finally { setModeBusy(false); }
  };
  const navLink = ({ href, label, Icon, tour }: (typeof NAV)[number], mobile: boolean) => (
    <Link key={href} href={href} data-tour={mobile ? undefined : tour} onClick={() => setMenuOpen(false)} className={cn("inline-flex items-center gap-2 rounded-lg font-medium transition-all duration-200 active:scale-95", mobile ? "px-3 py-2.5 text-base" : "px-3 py-1.5 text-sm", pathname === href ? "bg-muted" : "hover:bg-muted")}>
      <Icon className="h-4 w-4" />{label}
      {href === "/swap-requests" && pendingSwapCount > 0 && <Badge className="h-5 px-1.5 text-[10px] bg-yellow-500 text-yellow-950">{pendingSwapCount}</Badge>}
    </Link>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card pt-[env(safe-area-inset-top)]">
      <div className="container mx-auto px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 lg:gap-6 min-w-0">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger aria-label="Open menu" className="md:hidden p-2 -ml-1 rounded-lg hover:bg-muted transition-colors"><Menu className="h-5 w-5" /></SheetTrigger>
            <SheetContent side="left" className="w-72 pt-[env(safe-area-inset-top)]">
              <SheetHeader><SheetTitle className="flex items-center gap-2"><img src="/favicon.png" alt="" width={24} height={24} className="rounded" />WFH Planner</SheetTitle></SheetHeader>
              <nav className="flex flex-col gap-1 px-2">{NAV.map((n) => navLink(n, true))}</nav>
              <div className="px-4 sm:hidden"><TeamSwitcher /></div>
            </SheetContent>
          </Sheet>
          <Link href="/" className="flex items-center gap-2 font-semibold text-lg transition-opacity duration-200 hover:opacity-80 shrink-0">
            <img src="/favicon.png" alt="WFH Planner" width={28} height={28} className="rounded transition-transform duration-200 hover:scale-110" />
            <span className="hidden sm:inline">WFH Planner</span>
          </Link>
          <nav className="hidden md:flex items-center gap-1">{NAV.map((n) => navLink(n, false))}</nav>
        </div>
        <div className="flex items-center gap-1 sm:gap-3">
          <div className="hidden sm:block"><TeamSwitcher /></div>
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
            <PopoverContent className="w-[calc(100vw-1.5rem)] sm:w-80 p-0" align="end">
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
              {me?.hasSuperAdminRole && (
                <>
                  <DropdownMenuItem disabled={modeBusy} closeOnClick={false} onClick={handleAdminMode} className="justify-between">
                    <span className="inline-flex items-center">{isSuperAdmin ? <ShieldCheck className="mr-2 h-4 w-4 text-primary" /> : <ShieldOff className="mr-2 h-4 w-4" />}Super admin mode</span>
                    <span role="switch" aria-checked={isSuperAdmin} className={cn("relative h-4 w-7 rounded-full transition-colors", isSuperAdmin ? "bg-primary" : "bg-muted-foreground/40")}><span className={cn("absolute top-0.5 h-3 w-3 rounded-full bg-background transition-all", isSuperAdmin ? "left-3.5" : "left-0.5")} /></span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem onClick={handleTour}>
                <Compass className="mr-2 h-4 w-4" />Take a tour
              </DropdownMenuItem>
              {!["loading", "unsupported"].includes(push.state) && (
                <DropdownMenuItem disabled={push.busy} onClick={handlePush}>
                  {push.state === "on" ? <BellOff className="mr-2 h-4 w-4" /> : <BellRing className="mr-2 h-4 w-4" />}
                  {push.state === "on" ? "Turn off Friday alerts" : "Get Friday WFH alerts"}
                </DropdownMenuItem>
              )}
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
