import type { Note } from "@/lib/cloudnotes";

/**
 * Deadline reminders.
 *
 * A note can carry a deadline (`dueAt`) and "remind me N minutes before" (`remindMinutes`).
 * While CloudNotes is open the dashboard checks the clock and raises a notification; the
 * calendar export (.ics) lets a phone or computer calendar do it even when CloudNotes is closed.
 */

/** Keep in sync with REMIND_MINUTES in api/src/lib/notes.js. */
export const REMIND_OPTIONS: { minutes: number; label: string }[] = [
  { minutes: 0, label: "At the deadline" },
  { minutes: 15, label: "15 minutes before" },
  { minutes: 60, label: "1 hour before" },
  { minutes: 1440, label: "1 day before" },
  { minutes: 2880, label: "2 days before" },
];

export const DEFAULT_REMIND_MINUTES = 60;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const NOTIFIED_KEY = "cnReminded";
/** Reminders that went off more than this long ago are not announced after the fact. */
const STALE_AFTER = 24 * HOUR;

/** When the reminder should go off (epoch ms), or null when the note has no deadline. */
export function reminderTime(note: Pick<Note, "dueAt" | "remindMinutes">): number | null {
  if (typeof note.dueAt !== "number") return null;
  return note.dueAt - (note.remindMinutes ?? DEFAULT_REMIND_MINUTES) * MINUTE;
}

export type DueState = "overdue" | "soon" | "later";

/** `soon` means the deadline is within a day. */
export function dueState(dueAt: number, now = Date.now()): DueState {
  if (dueAt < now) return "overdue";
  return dueAt - now <= 24 * HOUR ? "soon" : "later";
}

/** Live notes that have a deadline, soonest first. */
export function notesWithDeadline(notes: Note[]): Note[] {
  return notes
    .filter((note) => typeof note.dueAt === "number" && !note.deletedAt)
    .sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0));
}

/** `<input type="datetime-local">` value for an epoch time, in the person's own time zone. */
export function toLocalInputValue(epoch: number): string {
  const date = new Date(epoch);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Epoch time for a `datetime-local` value, or null when it is empty or invalid. */
export function fromLocalInputValue(value: string): number | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
}

/* ---------- which reminders have already been announced ---------- */

function readNotified(): Record<string, true> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(NOTIFIED_KEY) ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, true>) : {};
  } catch {
    return {};
  }
}

/** One key per note + deadline + lead time, so changing the deadline re-arms the reminder. */
function notifiedKey(note: Note): string {
  return `${note.id}:${note.dueAt}:${note.remindMinutes ?? DEFAULT_REMIND_MINUTES}`;
}

/**
 * Notes whose reminder time has passed and that have not been announced yet. Announcing marks
 * them, so each reminder goes off once per device. Very old reminders are marked silently.
 */
export function takeDueReminders(notes: Note[], now = Date.now()): Note[] {
  const notified = readNotified();
  const due: Note[] = [];
  let changed = false;
  for (const note of notesWithDeadline(notes)) {
    const fireAt = reminderTime(note);
    if (fireAt === null || fireAt > now) continue;
    const key = notifiedKey(note);
    if (notified[key]) continue;
    notified[key] = true;
    changed = true;
    if (now - fireAt <= STALE_AFTER) due.push(note);
  }
  if (changed) {
    try {
      localStorage.setItem(NOTIFIED_KEY, JSON.stringify(notified));
    } catch {
      // Storage full or blocked: worst case a reminder repeats.
    }
  }
  return due;
}

/* ---------- messages ---------- */

export function formatDue(dueAt: number, now = Date.now()): string {
  const date = new Date(dueAt);
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return date.toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
    hour: "numeric",
    minute: "2-digit",
  });
}

export function reminderMessage(note: Note, now = Date.now()): string {
  if (typeof note.dueAt !== "number") return "";
  const left = note.dueAt - now;
  if (left < -MINUTE) return `Overdue since ${formatDue(note.dueAt, now)}`;
  if (left < MINUTE) return "Due now";
  const minutes = Math.round(left / MINUTE);
  if (minutes < 60) return `Due in ${minutes} minute${minutes === 1 ? "" : "s"} (${formatDue(note.dueAt, now)})`;
  const hours = Math.round(left / HOUR);
  if (hours < 48) return `Due in ${hours} hour${hours === 1 ? "" : "s"} (${formatDue(note.dueAt, now)})`;
  return `Due ${formatDue(note.dueAt, now)}`;
}

/* ---------- browser notifications ---------- */

export function notificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function notificationPermission(): NotificationPermission | "unsupported" {
  return notificationsSupported() ? Notification.permission : "unsupported";
}

/** Must be called from a click or key press, or the browser ignores it. */
export async function askForNotifications(): Promise<NotificationPermission | "unsupported"> {
  if (!notificationsSupported()) return "unsupported";
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/** Shows a system notification when allowed; returns whether one was shown. */
export function showSystemNotification(note: Note, onClick?: () => void): boolean {
  if (notificationPermission() !== "granted") return false;
  try {
    const notification = new Notification(`Reminder: ${note.title}`, {
      body: reminderMessage(note),
      tag: `cloudnotes-${note.id}`,
    });
    notification.onclick = () => {
      window.focus();
      onClick?.();
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}

/* ---------- calendar export ---------- */

function icsStamp(epoch: number): string {
  return new Date(epoch).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function icsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** Fold long lines at 75 characters, as the calendar format requires. */
function icsFold(line: string): string {
  const parts: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    parts.push(rest.slice(0, 74));
    rest = ` ${rest.slice(74)}`;
  }
  parts.push(rest);
  return parts.join("\r\n");
}

/** A one-event calendar file with an alarm; null when the note has no deadline. */
export function buildIcs(note: Note, now = Date.now()): string | null {
  if (typeof note.dueAt !== "number") return null;
  const minutes = note.remindMinutes ?? DEFAULT_REMIND_MINUTES;
  const description = note.body.trim().slice(0, 500);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CloudNotes//Reminders//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${note.id}-${note.dueAt}@cloudnotes`,
    `DTSTAMP:${icsStamp(now)}`,
    `DTSTART:${icsStamp(note.dueAt)}`,
    `DTEND:${icsStamp(note.dueAt + 30 * MINUTE)}`,
    `SUMMARY:${icsText(`Deadline: ${note.title}`)}`,
    ...(description ? [`DESCRIPTION:${icsText(description)}`] : []),
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsText(note.title)}`,
    `TRIGGER:-PT${minutes}M`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return `${lines.map(icsFold).join("\r\n")}\r\n`;
}

/** Download the calendar file for a note; returns false when it has no deadline. */
export function downloadIcs(note: Note): boolean {
  const ics = buildIcs(note);
  if (!ics) return false;
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${note.title.replace(/[^\w -]+/g, "").trim().slice(0, 40) || "note"}-deadline.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
