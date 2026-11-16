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

  it("deletes a folder, keeps its notes (trashed too) in General Study, and only for the caller", async () => {
    const supabase = createFakeSupabase();
    const folders = createFoldersService(supabase);
    const notes = createNotesService(supabase);
    await folders.add("a", { name: "Physics" });
    await folders.add("b", { name: "Physics" });
    const first = await notes.create("a", note({ title: "Live", category: "Physics" }));
    const second = await notes.create("a", note({ title: "Gone", category: "Physics" }));
    await notes.update("a", second.id, { trashed: true });
    await notes.create("b", note({ title: "Theirs", category: "Physics" }));
    await notes.create("a", note({ title: "Elsewhere", category: "Databases" }));

    expect(await folders.remove("a", "Physics")).toBe(2);

    expect(await folders.list("a")).toEqual([]);
    expect(await folders.list("b")).toEqual(["Physics"]);
    const mine = await notes.list("a");
    expect(mine.find((n) => n.id === first.id)).toMatchObject({ category: "General Study" });
    expect(mine.find((n) => n.id === second.id)).toMatchObject({ category: "General Study" });
    expect(mine.find((n) => n.title === "Elsewhere")).toMatchObject({ category: "Databases" });
    expect((await notes.list("b"))[0]).toMatchObject({ category: "Physics" });
    expect(await folders.remove("a", "Physics")).toBe(0); // deleting twice is harmless
  });
});

describe("built-in folders", () => {
  it("can be deleted (notes go to General Study) and brought back by creating them again", async () => {
    const supabase = createFakeSupabase();
    const folders = createFoldersService(supabase);
    const notes = createNotesService(supabase);
    const kept = await notes.create("a", note({ category: "Databases" }));

    expect(await folders.remove("a", "databases")).toBe(1);
    expect(await folders.state("a")).toEqual({ folders: [], hidden: ["Databases"] });
    expect(await folders.state("b")).toEqual({ folders: [], hidden: [] });
    expect((await notes.list("a")).find((n) => n.id === kept.id)).toMatchObject({
      category: "General Study",
    });
    expect(await folders.remove("a", "Databases")).toBe(0); // twice is harmless

    expect(await rejects(folders.add("a", { name: "Algorithms" }))).toMatchObject({ status: 409 });
    expect(await folders.add("a", { name: "databases" })).toBe("Databases");
    expect(await folders.state("a")).toEqual({ folders: [], hidden: [] });
  });

  it("never deletes General Study", async () => {
    const folders = createFoldersService(createFakeSupabase());
    expect(await rejects(folders.remove("a", "General Study"))).toMatchObject({ status: 400 });
    expect(await rejects(folders.remove("a", "general study"))).toMatchObject({ status: 400 });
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
