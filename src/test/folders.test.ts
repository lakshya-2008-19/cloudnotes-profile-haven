import { beforeEach, describe, expect, it } from "vitest";

import { checkFolderName, folderTone, listFolders } from "@/lib/folders";
import { addNote, getNotes } from "@/lib/cloudnotes";
import {
  createFolder,
  deleteFolder,
  loadFolders,
  loadNotes,
  loadFolderState,
  removeNote,
  updateNote,
} from "@/lib/notes-service";

describe("folder names", () => {
  it("tidies valid names and explains invalid ones", () => {
    expect(checkFolderName("  Machine   Learning ")).toEqual({ name: "Machine Learning" });
    expect(checkFolderName("   ")).toEqual({ error: "Give the folder a name." });
    expect(checkFolderName("x".repeat(31))).toMatchObject({ error: expect.stringMatching(/30/) });
    expect(checkFolderName("<b>")).toMatchObject({ error: expect.stringMatching(/letters/) });
  });

  it("lists built-in, custom and orphaned folders once, ignoring case", () => {
    expect(listFolders(["A", "B"], ["c", "b"], ["C", "D", "a"])).toEqual(["A", "B", "c", "D"]);
  });

  it("keeps built-in colours and gives custom folders a stable one", () => {
    expect(folderTone("Azure Services").icon).toBe("text-folder-blue");
    expect(folderTone("Physics")).toEqual(folderTone("Physics"));
  });
});

describe("local notes: favorites, trash and folders", () => {
  beforeEach(() => localStorage.clear());

  it("stars a note, trashes it, restores it and deletes it for good", async () => {
    const note = addNote({ title: "Quantum", category: "General Study", body: "", tags: [] });

    expect((await updateNote("local", note.id, { favorite: true })).favorite).toBe(true);
    const trashed = await updateNote("local", note.id, { trashed: true });
    expect(trashed.deletedAt).toEqual(expect.any(Number));
    expect(trashed.favorite).toBe(true);
    expect(trashed.updatedAt).toBe(note.updatedAt);
    expect((await loadNotes("local")).find((n) => n.id === note.id)?.deletedAt).toBeTruthy();

    expect((await updateNote("local", note.id, { trashed: false })).deletedAt).toBeNull();

    await removeNote("local", note.id);
    expect(getNotes().some((n) => n.id === note.id)).toBe(false);
  });

  it("creates and lists custom folders, refusing duplicates", async () => {
    expect(await createFolder("guest", "  Physics ")).toBe("Physics");
    expect(await loadFolders("guest")).toEqual(["Physics"]);

    await expect(createFolder("guest", "physics")).rejects.toThrow(/already have/);
    await expect(createFolder("guest", "algorithms")).rejects.toThrow(/already have/);
    await expect(createFolder("guest", "")).rejects.toThrow(/name/);

  });

  it("lets a built-in folder be deleted and created again, but never General Study", async () => {
    const before = getNotes().filter((n) => n.category === "Databases").length;
    addNote({ title: "Joins", category: "Databases", body: "", tags: [] });

    expect(await deleteFolder("guest", "Databases")).toBe(before + 1);
    expect((await loadFolderState("guest")).hidden).toEqual(["Databases"]);
    expect(getNotes().find((n) => n.title === "Joins")?.category).toBe("General Study");
    expect(getNotes().some((n) => n.category === "Databases")).toBe(false);

    await expect(createFolder("guest", "algorithms")).rejects.toThrow(/already have/);
    expect(await createFolder("guest", "databases")).toBe("Databases");
    expect((await loadFolderState("guest")).hidden).toEqual([]);

    await expect(deleteFolder("guest", "General Study")).rejects.toThrow(/cannot be deleted/);
  });

  it("deletes a folder but keeps its notes, moving them to General Study", async () => {
    await createFolder("guest", "Physics");
    const live = addNote({ title: "Atoms", category: "Physics", body: "", tags: [] });
    const trashed = addNote({ title: "Old", category: "Physics", body: "", tags: [] });
    updateNote("guest", trashed.id, { trashed: true });
    addNote({ title: "Other", category: "Databases", body: "", tags: [] });

    expect(await deleteFolder("guest", "Physics")).toBe(2);

    expect(await loadFolders("guest")).toEqual([]);
    const byId = Object.fromEntries(getNotes().map((n) => [n.id, n.category]));
    expect(byId[live.id]).toBe("General Study");
    expect(byId[trashed.id]).toBe("General Study");
    expect(getNotes().find((n) => n.title === "Other")?.category).toBe("Databases");
    expect(await deleteFolder("guest", "Physics")).toBe(0);
  });
});
