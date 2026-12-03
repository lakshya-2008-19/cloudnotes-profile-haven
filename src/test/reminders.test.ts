import { beforeEach, describe, expect, it } from "vitest";
import type { Note } from "@/lib/cloudnotes";
import {
  buildIcs,
  dueState,
  fromLocalInputValue,
  notesWithDeadline,
  reminderTime,
  takeDueReminders,
  toLocalInputValue,
} from "@/lib/reminders";

const HOUR = 3_600_000;
const NOW = 1_800_000_000_000;

const note = (overrides: Partial<Note> = {}): Note => ({
  id: "n1",
  title: "Essay, due; soon",
  category: "General Study",
  body: "Chapter 1\nChapter 2",
  tags: [],
  createdAt: NOW,
  updatedAt: NOW,
  ...overrides,
});

beforeEach(() => localStorage.clear());

describe("reminder times", () => {
  it("fires remindMinutes before the deadline", () => {
    expect(reminderTime({ dueAt: NOW + 5 * HOUR, remindMinutes: 60 })).toBe(NOW + 4 * HOUR);
    expect(reminderTime({ dueAt: null, remindMinutes: null })).toBeNull();
  });

  it("classifies deadlines", () => {
    expect(dueState(NOW - 1, NOW)).toBe("overdue");
    expect(dueState(NOW + 2 * HOUR, NOW)).toBe("soon");
    expect(dueState(NOW + 10 * 24 * HOUR, NOW)).toBe("later");
  });

  it("lists live notes with deadlines, soonest first", () => {
    const list = notesWithDeadline([
      note({ id: "late", dueAt: NOW + 9 * HOUR }),
      note({ id: "none" }),
      note({ id: "trashed", dueAt: NOW + HOUR, deletedAt: NOW }),
      note({ id: "early", dueAt: NOW + HOUR }),
    ]);
    expect(list.map((n) => n.id)).toEqual(["early", "late"]);
  });

  it("round-trips the datetime-local value", () => {
    const value = toLocalInputValue(NOW);
    expect(fromLocalInputValue(value)).toBe(Math.floor(NOW / 60_000) * 60_000);
    expect(fromLocalInputValue("")).toBeNull();
  });
});

describe("takeDueReminders", () => {
  it("announces a due reminder once", () => {
    const due = note({ dueAt: NOW + HOUR, remindMinutes: 60 });
    expect(takeDueReminders([due], NOW - 1)).toEqual([]);
    expect(takeDueReminders([due], NOW)).toHaveLength(1);
    expect(takeDueReminders([due], NOW + 1000)).toEqual([]);
  });

  it("does not announce a reminder that went off over a day ago", () => {
    const old = note({ dueAt: NOW, remindMinutes: 0 });
    expect(takeDueReminders([old], NOW + 25 * HOUR)).toEqual([]);
  });

  it("announces again after the deadline is moved", () => {
    expect(takeDueReminders([note({ dueAt: NOW, remindMinutes: 0 })], NOW)).toHaveLength(1);
    expect(takeDueReminders([note({ dueAt: NOW + 2 * HOUR, remindMinutes: 0 })], NOW + 2 * HOUR)).toHaveLength(1);
  });
});

describe("calendar file", () => {
  it("builds an event with an alarm and escapes text", () => {
    const ics = buildIcs(note({ dueAt: Date.UTC(2027, 0, 15, 9, 30), remindMinutes: 1440 }), NOW)!;
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain("DTSTART:20270115T093000Z");
    expect(ics).toContain("TRIGGER:-PT1440M");
    expect(ics).toContain("SUMMARY:Deadline: Essay\\, due\; soon");
    expect(ics).toContain("\r\n");
  });

  it("returns null without a deadline", () => {
    expect(buildIcs(note())).toBeNull();
  });
});
