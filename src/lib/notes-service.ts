import { checkFolderName, sameFolder } from "@/lib/folders";
import {
  addNote as addLocalNote,
  deleteNote as deleteLocalNote,
  getLocalFolders,
  getLocalHiddenFolders,
  getNotes as getLocalNotes,
  getSessionToken,
  NOTE_CATEGORIES,
  saveLocalFolders,
  saveLocalHiddenFolders,
  saveNotes as saveLocalNotes,
  updateNote as updateLocalNote,
  type AuthMode,
  type Note,
} from "@/lib/cloudnotes";

/**
 * Notes access for the dashboard.
 *
 * - "account" sessions talk to the Static Web Apps managed API (/api), which stores notes in
 *   Supabase on the user's behalf. The browser never sees a Supabase key.
 * - "local" and "guest" sessions keep notes in localStorage, exactly as before.
 */

/** Where notes go when the folder they were in is deleted. */
export const FALLBACK_FOLDER = "General Study";

export type NewNoteInput = Pick<Note, "title" | "category" | "body" | "tags" | "attachment"> &
  Partial<Pick<Note, "dueAt" | "remindMinutes">>;

interface ApiNote {
  id: string;
  title: string;
  category: string;
  body: string;
  tags: string[];
  updatedAt: number;
  favorite?: boolean;
  deletedAt?: number | null;
  attachment?: { name: string; size: number; url: string };
  dueAt?: number | null;
  remindMinutes?: number | null;
}

export class NotesApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "NotesApiError";
    this.status = status;
  }

  /** The account session ended or was never valid, so the user must sign in again. */
  get isSignedOut() {
    return this.status === 401 || this.status === 403;
  }
}

/** True when notes for this session are stored through the API rather than in the browser. */
export function usesCloudNotes(mode: AuthMode | undefined): boolean {
  return mode === "account";
}

function fromApi(note: ApiNote): Note {
  return {
    id: note.id,
    title: note.title,
    category: note.category,
    body: note.body,
    tags: note.tags,
    updatedAt: note.updatedAt,
    favorite: Boolean(note.favorite),
    deletedAt: note.deletedAt ?? null,
    dueAt: note.dueAt ?? null,
    remindMinutes: note.dueAt ? (note.remindMinutes ?? 60) : null,
    ...(note.attachment
      ? {
          attachment: {
            name: note.attachment.name,
            size: note.attachment.size,
            dataUrl: note.attachment.url,
          },
        }
      : {}),
  };
}

export async function request<T>(path: string, init?: RequestInit): Promise<T | undefined> {
  let response: Response;
  const token = getSessionToken();
  try {
    response = await fetch(path, {
      credentials: "same-origin",
      ...init,
      headers: {
        Accept: "application/json",
        ...(token ? { "X-CN-Session": token } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new NotesApiError(0, "Could not reach CloudNotes. Check your connection and try again.");
  }

  if (!response.ok) {
    let message = "";
    try {
      const payload = (await response.json()) as { error?: unknown };
      if (typeof payload.error === "string") message = payload.error;
    } catch {
      // Non-JSON error body (for example a gateway page); fall through to the generic message.
    }
    throw new NotesApiError(
      response.status,
      message || "CloudNotes could not complete that request. Please try again.",
    );
  }

  if (response.status === 204) return undefined;
  return (await response.json()) as T;
}

export async function loadNotes(mode: AuthMode | undefined): Promise<Note[]> {
  if (!usesCloudNotes(mode)) return getLocalNotes();
  const payload = await request<{ notes: ApiNote[] }>("/api/notes");
  return (payload?.notes ?? []).map(fromApi);
}

export async function createNote(mode: AuthMode | undefined, input: NewNoteInput): Promise<Note> {
  if (!usesCloudNotes(mode)) {
    try {
      return addLocalNote(input);
    } catch {
      throw new NotesApiError(
        0,
        "This browser could not store the note. Try a smaller attachment or free some space.",
      );
    }
  }
  const payload = await request<{ note: ApiNote }>("/api/notes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!payload) throw new NotesApiError(500, "CloudNotes returned an empty response.");
  return fromApi(payload.note);
}

export async function removeNote(mode: AuthMode | undefined, id: string): Promise<void> {
  if (!usesCloudNotes(mode)) {
    deleteLocalNote(id);
    return;
  }
  await request(`/api/notes/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** Star or unstar a note, or move it to / out of the trash. */
export async function updateNote(
  mode: AuthMode | undefined,
  id: string,
  patch: {
    favorite?: boolean;
    trashed?: boolean;
    dueAt?: number | null;
    remindMinutes?: number | null;
  },
): Promise<Note> {
  if (!usesCloudNotes(mode)) return updateLocalNote(id, patch);
  const payload = await request<{ note: ApiNote }>(`/api/notes/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!payload) throw new NotesApiError(500, "CloudNotes returned an empty response.");
  return fromApi(payload.note);
}

export interface FolderState {
  /** Folders the person created (built-in ones are not included). */
  folders: string[];
  /** Built-in folders the person deleted; they stay out of the list until created again. */
  hidden: string[];
}

export async function loadFolderState(mode: AuthMode | undefined): Promise<FolderState> {
  if (!usesCloudNotes(mode)) {
    return { folders: getLocalFolders(), hidden: getLocalHiddenFolders() };
  }
  const payload = await request<Partial<FolderState>>("/api/folders");
  return { folders: payload?.folders ?? [], hidden: payload?.hidden ?? [] };
}

/** The person's own folders (built-in ones are not included). */
export async function loadFolders(mode: AuthMode | undefined): Promise<string[]> {
  return (await loadFolderState(mode)).folders;
}

const builtInFolder = (name: string) => NOTE_CATEGORIES.find((folder) => sameFolder(folder, name));

/**
 * Create a folder. Typing the name of a built-in folder that was deleted brings that folder back
 * (the returned name is then its built-in spelling).
 */
export async function createFolder(mode: AuthMode | undefined, rawName: string): Promise<string> {
  const checked = checkFolderName(rawName);
  if ("error" in checked) throw new NotesApiError(400, checked.error);
  const { name } = checked;

  if (!usesCloudNotes(mode)) {
    const existing = getLocalFolders();
    const hidden = getLocalHiddenFolders();
    const builtIn = builtInFolder(name);
    if (builtIn) {
      if (!hidden.includes(builtIn)) {
        throw new NotesApiError(409, "You already have a folder with that name.");
      }
      saveLocalHiddenFolders(hidden.filter((folder) => folder !== builtIn));
      return builtIn;
    }
    if (existing.some((folder) => sameFolder(folder, name))) {
      throw new NotesApiError(409, "You already have a folder with that name.");
    }
    saveLocalFolders([...existing, name]);
    return name;
  }
  const payload = await request<{ name: string }>("/api/folders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  return payload?.name ?? name;
}

/**
 * Delete a folder (one the person made, or a built-in one except General Study). Its notes
 * (trashed ones too) are kept and moved to General Study. Resolves with how many notes moved.
 */
export async function deleteFolder(mode: AuthMode | undefined, name: string): Promise<number> {
  if (name === FALLBACK_FOLDER) {
    throw new NotesApiError(400, `${FALLBACK_FOLDER} cannot be deleted.`);
  }
  if (!usesCloudNotes(mode)) {
    const notes = getLocalNotes();
    const inFolder = notes.filter((note) => note.category === name);
    if (inFolder.length > 0) {
      saveLocalNotes(
        notes.map((note) => (note.category === name ? { ...note, category: FALLBACK_FOLDER } : note)),
      );
    }
    saveLocalFolders(getLocalFolders().filter((folder) => folder !== name));
    const builtIn = builtInFolder(name);
    if (builtIn) {
      const hidden = getLocalHiddenFolders();
      if (!hidden.includes(builtIn)) saveLocalHiddenFolders([...hidden, builtIn]);
    }
    return inFolder.length;
  }
  const payload = await request<{ moved: number }>(`/api/folders/${encodeURIComponent(name)}`, {
    method: "DELETE",
  });
  return payload?.moved ?? 0;
}
