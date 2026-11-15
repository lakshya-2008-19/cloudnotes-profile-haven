import { beforeEach, describe, expect, it } from "vitest";

import { checkFolderName, folderTone, listFolders } from "@/lib/folders";
import { addNote, getNotes } from "@/lib/cloudnotes";
import {
  createFolder,
  deleteFolder,
  loadFolders,
  loadNotes,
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

  it("creates, lists and removes custom folders, refusing duplicates and non-empty ones", async () => {
    expect(await createFolder("guest", "  Physics ")).toBe("Physics");
    expect(await loadFolders("guest")).toEqual(["Physics"]);

    await expect(createFolder("guest", "physics")).rejects.toThrow(/already have/);
    await expect(createFolder("guest", "algorithms")).rejects.toThrow(/already have/);
    await expect(createFolder("guest", "")).rejects.toThrow(/name/);

    addNote({ title: "Atoms", category: "Physics", body: "", tags: [] });
    await expect(deleteFolder("guest", "Physics")).rejects.toThrow(/Move or delete/);

    const [note] = getNotes().filter((n) => n.category === "Physics");
    await removeNote("guest", note!.id);
    await deleteFolder("guest", "Physics");
    expect(await loadFolders("guest")).toEqual([]);
  });
});
