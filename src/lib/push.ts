import { sendNotification, setVapidDetails } from "web-push";
import { inArray } from "drizzle-orm";
import { db } from "./db";
import { pushSubscriptions } from "./schema";

export type PushPayload = { title: string; body: string; url?: string; tag?: string };

const vapid = { subject: process.env.VAPID_SUBJECT ?? "mailto:admin@example.com", publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
export const pushEnabled = !!(vapid.publicKey && vapid.privateKey);
if (pushEnabled) setVapidDetails(vapid.subject, vapid.publicKey!, vapid.privateKey!);

/** Sends a per-employee payload to every device they subscribed; endpoints the push service reports gone are pruned. */
export async function pushToEmployees(employeeIds: string[], payloadFor: (employeeId: string) => PushPayload) {
  if (!pushEnabled || !employeeIds.length) return { sent: 0, pruned: 0 };
  const subs = await db.select().from(pushSubscriptions).where(inArray(pushSubscriptions.employeeId, employeeIds));
  const results = await Promise.allSettled(subs.map((s) => sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payloadFor(s.employeeId)), { TTL: 60 * 60 * 24 })));
  const gone = subs.filter((_, i) => { const r = results[i]; return r.status === "rejected" && [404, 410].includes((r.reason as { statusCode?: number }).statusCode ?? 0); }).map((s) => s.endpoint);
  if (gone.length) await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.endpoint, gone));
  return { sent: results.filter((r) => r.status === "fulfilled").length, pruned: gone.length };
}
