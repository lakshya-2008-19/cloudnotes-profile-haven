// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { createNotesService, parseNewNote } = require("../src/lib/notes");
const { createFakeSupabase } = require("./fake-supabase");

const note = (overrides = {}) => parseNewNote({ title: "T", category: "Databases", body: "", ...overrides });
const rawNote = (overrides = {}) => () => parseNewNote({ title: "T", category: "Databases", body: "", ...overrides });
const inDays = (days) => Date.now() + days * 86_400_000;

describe("note deadlines and reminders", () => {
  it("has no deadline unless one is set", async () => {
    const service = createNotesService(createFakeSupabase());
    const saved = await service.create("a", note());
    expect(saved).toMatchObject({ dueAt: null, remindMinutes: null });
  });

  it("stores a deadline with its reminder, defaulting to 1 hour before", async () => {
    const service = createNotesService(createFakeSupabase());
    const due = inDays(2);
    const withDefault = await service.create("a", note({ dueAt: due }));
    expect(withDefault).toMatchObject({ dueAt: due, remindMinutes: 60 });
    const custom = await service.create("a", note({ dueAt: due, remindMinutes: 1440 }));
    expect(custom.remindMinutes).toBe(1440);
  });

  it("rejects an unknown reminder option or a nonsense deadline", async () => {
    expect(rawNote({ dueAt: inDays(1), remindMinutes: 7 })).toThrow();
    expect(rawNote({ dueAt: "tomorrow" })).toThrow();
  });

  it("sets, changes and clears the reminder on an existing note", async () => {
    const service = createNotesService(createFakeSupabase());
    const created = await service.create("a", note());
    const due = inDays(3);

    const set = await service.update("a", created.id, { dueAt: due });
    expect(set).toMatchObject({ dueAt: due, remindMinutes: 60 });
    const changed = await service.update("a", created.id, { remindMinutes: 15 });
    expect(changed).toMatchObject({ dueAt: due, remindMinutes: 15 });
    const cleared = await service.update("a", created.id, { dueAt: null });
    expect(cleared).toMatchObject({ dueAt: null, remindMinutes: null });
  });
});
