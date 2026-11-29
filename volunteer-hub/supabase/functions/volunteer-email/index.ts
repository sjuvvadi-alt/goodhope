// Volunteer Hub email function (Supabase Edge Function, Deno).
// One self-contained file so it can be pasted into the Supabase dashboard editor.
//
// Requests it handles (JSON body, POST):
//   { type: "confirmation", shift_id }            signed-in volunteer, after signing up
//   { type: "count", audience }                   admin: how many people a message would reach
//   { type: "message", audience, subject, body,   admin: send a message
//     announcement_id? }
//   { type: "reminders" }                         daily scheduled job (needs x-cron-secret header)
//
// audience: { kind: "all" } | { kind: "event", event_id } | { kind: "shift", shift_id }
//
// Secrets to set (Supabase → Edge Functions → Secrets):
//   RESEND_API_KEY  from resend.com
//   EMAIL_FROM      e.g. "Good Hope Volunteers <volunteers@yourdomain.org>" (domain verified in Resend)
//   EMAIL_REPLY_TO  optional, where replies go, e.g. "office@yourdomain.org"
//   SITE_URL        your Volunteer Hub address, e.g. "https://volunteer.yourdomain.org"
//   ORG_NAME        e.g. "Good Hope Inc."
//   TIMEZONE        e.g. "America/New_York" (times in emails are shown in this zone)
//   CRON_SECRET     any long random string; the same value goes in the reminder schedule
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.

import { createClient } from "npm:@supabase/supabase-js@2";

const env = (k: string, d = "") => Deno.env.get(k) ?? d;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...CORS, "Content-Type": "application/json" } });

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

type Recipient = { email: string; name: string };
type Audience = { kind: "all" } | { kind: "event"; event_id: string } | { kind: "shift"; shift_id: string };

// ---------- formatting ----------
const fmtWhen = (startIso: string, endIso: string) => {
  const tz = env("TIMEZONE", "America/New_York");
  const day = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", month: "long", day: "numeric" }).format(new Date(startIso));
  const t = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" });
  return `${day}, ${t.format(new Date(startIso))} – ${t.format(new Date(endIso))}`;
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const firstName = (name: string) => (name || "").trim().split(/\s+/)[0] || "there";

function render(greetingName: string, paragraphs: string[], details?: [string, string][]) {
  const org = env("ORG_NAME", "our organization");
  const site = env("SITE_URL");
  const text = [
    `Hi ${firstName(greetingName)},`, "",
    ...paragraphs.flatMap((p) => [p, ""]),
    ...(details || []).map(([k, v]) => `${k}: ${v}`),
    ...(details?.length ? [""] : []),
    site ? `Your shifts and profile: ${site}` : "",
    "", `— ${org}`,
  ].join("\n");
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:#17241f;max-width:560px">
    <p>Hi ${esc(firstName(greetingName))},</p>
    ${paragraphs.map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("")}
    ${details?.length ? `<table style="border-collapse:collapse;margin:8px 0 16px">${details.map(([k, v]) =>
      `<tr><td style="padding:4px 16px 4px 0;color:#5a6b63;vertical-align:top">${esc(k)}</td><td style="padding:4px 0"><strong>${esc(v)}</strong></td></tr>`).join("")}</table>` : ""}
    ${site ? `<p><a href="${esc(site)}" style="display:inline-block;background:#0e3b6a;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:bold">Open Volunteer Hub</a></p>` : ""}
    <p style="color:#5a6b63;font-size:13px;margin-top:24px">${esc(org)}${site ? ` · You can change your email preferences in your profile at ${esc(site)}` : ""}</p>
  </div>`;
  return { text, html };
}

// ---------- sending (Resend batch API, up to 100 per request) ----------
async function sendAll(messages: { to: string; subject: string; text: string; html: string }[]) {
  const key = env("RESEND_API_KEY");
  const from = env("EMAIL_FROM");
  if (!key || !from) throw new HttpError(500, "Email isn't set up yet: add RESEND_API_KEY and EMAIL_FROM in the function's secrets.");
  const replyTo = env("EMAIL_REPLY_TO");
  let sent = 0, failed = 0;
  const okIdx: number[] = []; // positions in `messages` that were accepted
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100).map((m) => ({
      from, to: [m.to], subject: m.subject, text: m.text, html: m.html, ...(replyTo ? { reply_to: replyTo } : {}),
    }));
    const res = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(chunk),
    });
    if (res.ok) {
      sent += chunk.length;
      chunk.forEach((_, j) => okIdx.push(i + j));
    } else {
      failed += chunk.length;
      console.error("Resend error", res.status, await res.text());
    }
  }
  return { sent, failed, okIdx };
}

// ---------- main ----------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  try {
    const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
    const body = await req.json().catch(() => ({}));

    if (body.type === "reminders") return json(await sendReminders(db, req));

    // Everything else needs a signed-in user.
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: userData } = token ? await db.auth.getUser(token) : { data: { user: null } };
    const user = userData?.user;
    if (!user) throw new HttpError(401, "Please sign in again.");

    if (body.type === "confirmation") return json(await sendConfirmation(db, user.id, String(body.shift_id || "")));

    const { data: me } = await db.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
    if (!me?.is_admin) throw new HttpError(403, "Only coordinators can send messages.");

    if (body.type === "count") {
      const { recipients, label } = await resolveAudience(db, body.audience);
      return json({ count: recipients.length, label });
    }
    if (body.type === "message") return json(await sendMessage(db, user.id, body));
    throw new HttpError(400, "Unknown request type.");
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (!(e instanceof HttpError)) console.error(e);
    return json({ error: e instanceof Error ? e.message : String(e) }, status);
  }
});

// deno-lint-ignore no-explicit-any
type DB = any;

async function resolveAudience(db: DB, audience: Audience): Promise<{ recipients: Recipient[]; label: string }> {
  if (!audience || !audience.kind) throw new HttpError(400, "Choose who to send to.");
  if (audience.kind === "all") {
    const { data, error } = await db.from("profiles")
      .select("email, full_name")
      .not("onboarding_completed_at", "is", null)
      .neq("status", "inactive")
      .eq("email_announcements", true);
    if (error) throw error;
    return { recipients: dedupe(data.map((p: { email: string; full_name: string }) => ({ email: p.email, name: p.full_name }))), label: "All volunteers" };
  }
  let shiftIds: string[];
  let label: string;
  if (audience.kind === "event") {
    const { data: ev, error } = await db.from("events").select("title, shifts(id)").eq("id", audience.event_id).single();
    if (error) throw new HttpError(404, "That event wasn't found.");
    shiftIds = ev.shifts.map((s: { id: string }) => s.id);
    label = `Signed up for ${ev.title}`;
  } else if (audience.kind === "shift") {
    const { data: sh, error } = await db.from("shifts").select("id, role, event:events(title)").eq("id", audience.shift_id).single();
    if (error) throw new HttpError(404, "That shift wasn't found.");
    shiftIds = [sh.id];
    label = `${sh.event?.title ?? "Event"} · ${sh.role}`;
  } else throw new HttpError(400, "Unknown audience.");
  if (!shiftIds.length) return { recipients: [], label };
  const { data, error } = await db.from("signups").select("guest_name, guest_email, volunteer:profiles(email, full_name)").in("shift_id", shiftIds);
  if (error) throw error;
  return { recipients: dedupe(data.map(signupContact).filter(Boolean) as Recipient[]), label };
}

// A sign-up's contact: the volunteer's account, or the details a coordinator typed for a phone sign-up.
// deno-lint-ignore no-explicit-any
function signupContact(g: any): Recipient | null {
  if (g.volunteer?.email) return { email: g.volunteer.email, name: g.volunteer.full_name };
  if (g.guest_email) return { email: g.guest_email, name: g.guest_name };
  return null;
}

function dedupe(list: Recipient[]) {
  const seen = new Set<string>();
  return list.filter((r) => {
    const k = (r.email || "").toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

async function sendMessage(db: DB, userId: string, body: { audience: Audience; subject?: string; body?: string; announcement_id?: string }) {
  const subject = String(body.subject || "").trim();
  const message = String(body.body || "").trim();
  if (!subject || !message) throw new HttpError(400, "Add a subject and a message.");
  if (subject.length > 200 || message.length > 20000) throw new HttpError(400, "That message is too long.");
  const { recipients, label } = await resolveAudience(db, body.audience);
  if (!recipients.length) throw new HttpError(400, "No one matches that audience yet.");
  const paragraphs = message.split(/\n{2,}/);
  const result = await sendAll(recipients.map((r) => ({ to: r.email, subject, ...render(r.name, paragraphs) })));
  await db.from("email_log").insert({ sent_by: userId, kind: "message", audience: label, subject, recipients: result.sent, failed: result.failed });
  if (body.announcement_id && result.sent) {
    await db.from("announcements").update({ emailed_at: new Date().toISOString() }).eq("id", body.announcement_id);
  }
  return { sent: result.sent, failed: result.failed, label };
}

async function sendConfirmation(db: DB, userId: string, shiftId: string) {
  const { data, error } = await db.from("signups")
    .select("id, volunteer:profiles(email, full_name), shift:shifts(role, starts_at, ends_at, notes, event:events(title, location))")
    .eq("shift_id", shiftId).eq("volunteer_id", userId).maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, "We couldn't find that sign-up.");
  const s = data.shift;
  const subject = `You're signed up: ${s.event.title}`;
  const details: [string, string][] = [["Event", s.event.title], ["Role", s.role], ["When", fmtWhen(s.starts_at, s.ends_at)]];
  if (s.event.location) details.push(["Where", s.event.location]);
  if (s.notes) details.push(["Note", s.notes]);
  const result = await sendAll([{
    to: data.volunteer.email, subject,
    ...render(data.volunteer.full_name, [
      "Thank you for signing up to volunteer! Here are the details of your shift.",
      "If your plans change, please cancel in the Volunteer Hub so someone else can take your spot. We'll send you a reminder the day before.",
    ], details),
  }]);
  await db.from("email_log").insert({ sent_by: userId, kind: "confirmation", audience: data.volunteer.email, subject, recipients: result.sent, failed: result.failed });
  return { sent: result.sent, failed: result.failed };
}

async function sendReminders(db: DB, req: Request) {
  const secret = env("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) throw new HttpError(401, "Not allowed.");
  const now = Date.now();
  // Shifts starting between 2 and 36 hours from now that haven't had a reminder.
  const { data: shifts, error } = await db.from("shifts")
    .select("id, role, starts_at, ends_at, notes, event:events(title, location, is_published)")
    .gte("starts_at", new Date(now + 2 * 3600e3).toISOString())
    .lte("starts_at", new Date(now + 36 * 3600e3).toISOString());
  if (error) throw error;
  const byId = new Map(shifts.filter((s: { event: { is_published: boolean } | null }) => s.event?.is_published).map((s: { id: string }) => [s.id, s]));
  if (!byId.size) return { sent: 0, failed: 0 };
  const { data: signups, error: e2 } = await db.from("signups")
    .select("id, shift_id, guest_name, guest_email, volunteer:profiles(email, full_name)")
    .in("shift_id", [...byId.keys()])
    .is("reminder_sent_at", null);
  if (e2) throw e2;
  // deno-lint-ignore no-explicit-any
  const todo = signups.filter((g: any) => signupContact(g));
  // deno-lint-ignore no-explicit-any
  const messages = todo.map((g: any) => {
    // deno-lint-ignore no-explicit-any
    const s: any = byId.get(g.shift_id);
    const details: [string, string][] = [["Role", s.role], ["When", fmtWhen(s.starts_at, s.ends_at)]];
    if (s.event.location) details.push(["Where", s.event.location]);
    if (s.notes) details.push(["Note", s.notes]);
    const who = signupContact(g)!;
    return {
      to: who.email,
      subject: `Reminder: ${s.event.title} is coming up`,
      ...render(who.name, [
        `This is a friendly reminder that you're volunteering at ${s.event.title} soon. We're looking forward to seeing you!`,
        "Can't make it anymore? Please cancel in the Volunteer Hub so we can find a replacement.",
      ], details),
    };
  });
  const result = messages.length ? await sendAll(messages) : { sent: 0, failed: 0, okIdx: [] as number[] };
  if (result.sent) {
    // Only mark the ones that went out; failures are retried on the next run.
    await db.from("signups").update({ reminder_sent_at: new Date().toISOString() }).in("id", result.okIdx.map((i) => todo[i].id));
    await db.from("email_log").insert({ kind: "reminder", audience: `${result.sent} volunteer(s)`, subject: "Shift reminders", recipients: result.sent, failed: result.failed });
  }
  return { sent: result.sent, failed: result.failed };
}
