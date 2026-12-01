import { useCallback, useEffect, useState } from "react";

/** `ios-install`: iOS only allows push for apps added to the Home Screen. */
export type PushState = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";

const VAPID_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const toBytes = (b64: string) => Uint8Array.from(atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const save = (sub: PushSubscription, method: "POST" | "DELETE") => fetch("/api/push", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(method === "POST" ? sub.toJSON() : { endpoint: sub.endpoint }) });

/** Registers the service worker and manages this device's Web Push subscription for the Friday WFH digest. */
export function usePushNotifications() {
  const [state, setState] = useState<PushState>("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const init = async () => {
      if (!("serviceWorker" in navigator)) return setState("unsupported");
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      const ios = /iPad|iPhone|iPod/.test(navigator.userAgent), standalone = window.matchMedia("(display-mode: standalone)").matches;
      if (!("PushManager" in window) || !VAPID_KEY) return setState(ios && !standalone ? "ios-install" : "unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const sub = await reg.pushManager.getSubscription();
      // Re-sync binds the device to whoever is signed in now
      if (sub) save(sub, "POST").catch(() => {});
      setState(sub ? "on" : "off");
    };
    init().catch(() => setState("unsupported"));
  }, []);

  const toggle = useCallback(async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready, current = await reg.pushManager.getSubscription();
      if (current) { await Promise.all([save(current, "DELETE"), current.unsubscribe()]); return setState("off"); }
      if ((await Notification.requestPermission()) !== "granted") return setState("denied");
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(VAPID_KEY!) });
      if (!(await save(sub, "POST")).ok) { await sub.unsubscribe(); throw new Error("save failed"); }
      setState("on");
    } finally { setBusy(false); }
  }, []);

  return { state, busy, toggle };
}
