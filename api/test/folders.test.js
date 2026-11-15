// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { createFoldersService } = require("../src/lib/folders");
const { createNotesService, normalizeFolderName } = require("../src/lib/notes");
const { createFakeSupabase } = require("./fake-supabase");

const rejects = async (promise) => promise.then(() => null, (error) => error);
const note = (overrides = {}) => ({ title: "T", category: "Databases", body: "", ...overrides });

describe("folder names", () => {
  it("trims, collapses spaces and rejects bad names", () => {
    expect(normalizeFolderName("  Machine   Learning ")).toBe("Machine Learning");
    for (const bad of ["", "   ", "x".repeat(31), "<script>", "a/b", 5, null]) {
      expect(() => normalizeFolderName(bad)).toThrow(/Folder names/);
    }
  });
});

describe("folders service", () => {
  it("adds and lists folders per account, without duplicates", async () => {
    const service = createFoldersService(createFakeSupabase());
    expect(await service.add("a", { name: " Physics " })).toBe("Physics");
    await service.add("b", { name: "Chemistry" });

    expect(await service.list("a")).toEqual(["Physics"]);
    expect(await service.list("b")).toEqual(["Chemistry"]);
    expect(await rejects(service.add("a", { name: "physics" }))).toMatchObject({ status: 409 });
    expect(await rejects(service.add("a", { name: "algorithms" }))).toMatchObject({ status: 409 });
    expect(await rejects(service.add("a", { name: "" }))).toMatchObject({ status: 400 });
  });

  it("only removes a folder that has no notes, and only the caller's", async () => {
    const supabase = createFakeSupabase();
    const folders = createFoldersService(supabase);
    const notes = createNotesService(supabase);
    await folders.add("a", { name: "Physics" });
    await notes.create("a", note({ category: "Physics" }));

    expect(await rejects(folders.remove("a", "Physics"))).toMatchObject({ status: 409 });

    await folders.remove("b", "Physics"); // someone else's call changes nothing
    expect(await folders.list("a")).toEqual(["Physics"]);

    const [{ id }] = await notes.list("a");
    await notes.remove("a", id);
    await folders.remove("a", "Physics");
    expect(await folders.list("a")).toEqual([]);
  });
});

describe("notes: custom folders, favorites and trash", () => {
  it("accepts a custom folder as the category", async () => {
    const notes = createNotesService(createFakeSupabase());
    const saved = await notes.create("a", note({ category: "Physics" }));
    expect(saved).toMatchObject({ category: "Physics", favorite: false, deletedAt: null });
  });

  it("stars, trashes and restores a note without touching other fields", async () => {
    const notes = createNotesService(createFakeSupabase());
    const { id, updatedAt } = await notes.create("a", note({ title: "Keep me" }));

    expect((await notes.update("a", id, { favorite: true })).favorite).toBe(true);

    const trashed = await notes.update("a", id, { trashed: true });
    expect(trashed.deletedAt).toEqual(expect.any(Number));
    expect(trashed).toMatchObject({ title: "Keep me", favorite: true, updatedAt });

    const restored = await notes.update("a", id, { trashed: false });
    expect(restored.deletedAt).toBeNull();
  });

  it("rejects bad updates and other people's notes", async () => {
    const notes = createNotesService(createFakeSupabase());
    const { id } = await notes.create("a", note());

    expect(await rejects(notes.update("b", id, { favorite: true }))).toMatchObject({ status: 404 });
    expect(await rejects(notes.update("a", "nope", { favorite: true }))).toMatchObject({
      status: 404,
    });
    expect(await rejects(notes.update("a", id, {}))).toMatchObject({ status: 400 });
    expect(await rejects(notes.update("a", id, { favorite: "yes" }))).toMatchObject({ status: 400 });
    expect(await rejects(notes.update("a", id, { title: "hijack" }))).toMatchObject({ status: 400 });
  });
});
