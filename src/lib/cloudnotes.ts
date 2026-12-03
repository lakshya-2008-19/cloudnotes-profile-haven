import type { NoteAttachment } from "@/lib/note-attachments";

/**
 * Data layer for CloudNotes.
 * - Profile (name, avatar) always lives in localStorage.
 * - Notes live in localStorage for "local" and "guest" sessions. Signed-in account sessions use
 *   the /api backend instead (see src/lib/notes-service.ts).
 */

export type AvatarPreset = "knight" | "scholar" | "wizard" | "scribe";

export const AVATAR_PRESETS: { id: AvatarPreset; label: string }[] = [
  { id: "knight", label: "Knight" },
  { id: "scholar", label: "Scholar" },
  { id: "wizard", label: "Wizard" },
  { id: "scribe", label: "Scribe" },
];

export interface Note {
  id: string;
  title: string;
  category: string;
  body: string;
  tags: string[];
  attachment?: NoteAttachment;
  updatedAt: number;
  /** Starred by the person; shown under Favorites. */
  favorite?: boolean;
  /** When the note was moved to the trash; absent or null for live notes. */
  deletedAt?: number | null;
  /** Deadline (epoch ms) the person wants to be reminded about; absent or null for none. */
  dueAt?: number | null;
  /** How many minutes before `dueAt` to remind (0 = at the deadline). */
  remindMinutes?: number | null;
}

export interface Profile {
  name: string;
  /** Base64 data URL of an uploaded photo; empty string means "use preset". */
  avatar: string;
  preset: AvatarPreset;
}

/**
 * - "account": a CloudNotes account (unique ID + password); notes and profile are stored in
 *   Supabase through /api, so they follow the account to every device.
 * - "local": the Knight ID/password form, a local-only mock; notes stay in this browser.
 * - "guest": "Continue as Guest"; notes stay in this browser.
 */
export type AuthMode = "account" | "local" | "guest";
export interface AuthState {
  mode: AuthMode;
  at: number;
  /** Account id; present for "account" sessions so profiles stay per account. */
  userId?: string;
}

/** The signed-in CloudNotes account as reported by /api/auth/me. */
export interface Account {
  userId: string;
  loginId: string;
}

const AUTH_KEY = "cnAuth";
const TOKEN_KEY = "cnSession";
const NAME_KEY = "userName";
const AVATAR_KEY = "userAvatar";
const PRESET_KEY = "userAvatarPreset";
const NOTES_KEY = "cloudNotes";
const FOLDERS_KEY = "cloudNoteFolders";
const HIDDEN_FOLDERS_KEY = "cloudNoteHiddenFolders";

/* ---------- auth ---------- */

export function getAuth(): AuthState | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthState;
    return parsed.mode === "account" || parsed.mode === "local" || parsed.mode === "guest"
      ? parsed
      : null;
  } catch {
    return null;
  }
}

export function setAuth(mode: AuthMode, userId?: string) {
  const state: AuthState = { mode, at: Date.now(), ...(userId ? { userId } : {}) };
  localStorage.setItem(AUTH_KEY, JSON.stringify(state));
}

/** Forget the sign-in flag and any account session token on this device. */
export function clearAuth() {
  localStorage.removeItem(AUTH_KEY);
  localStorage.removeItem(TOKEN_KEY);
}

/** Session token sent to /api as `X-CN-Session`; null when nobody is signed in. */
export function getSessionToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

/**
 * Ask the API who is signed in. Returns null when nobody is, the session expired, or the API
 * does not exist (plain `vite dev` without the SWA CLI).
 */
export async function fetchAccount(): Promise<Account | null> {
  const token = getSessionToken();
  if (!token) return null;
  try {
    const response = await fetch("/api/auth/me", {
      credentials: "same-origin",
      headers: { Accept: "application/json", "X-CN-Session": token },
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { account?: Partial<Account> | null };
    const account = payload.account;
    if (!account || typeof account.userId !== "string" || !account.userId) return null;
    return {
      userId: account.userId,
      loginId: typeof account.loginId === "string" ? account.loginId : "",
    };
  } catch {
    return null;
  }
}

/** Record a fresh sign-in or registration and use the ID as the name of a first-time profile. */
export function startAccountSession(token: string, account: Account) {
  localStorage.setItem(TOKEN_KEY, token);
  applyAccountSession(account);
}

/** Point this browser at `account` (keeps its profile separate from other accounts). */
export function applyAccountSession(account: Account) {
  setAuth("account", account.userId);
  if (!localStorage.getItem(profileKey(NAME_KEY)) && account.loginId) {
    saveProfile({ name: account.loginId.slice(0, 40), avatar: "", preset: "knight" });
  }
}

/** End the session; account sessions are also revoked on the server. */
export function signOut(mode: AuthMode | undefined) {
  const token = getSessionToken();
  if (mode === "account" && token) {
    void fetch("/api/auth/logout", {
      method: "POST",
      keepalive: true,
      headers: { "X-CN-Session": token },
    }).catch(() => {});
  }
  clearAuth();
  window.location.assign("/login");
}

/* ---------- profile (localStorage, one profile per sign-in mode) ---------- */

/**
 * Each sign-in mode keeps its own profile so changing your photo or name in one mode does not
 * change the others:
 * - "local" (Knight ID form) uses the original, unsuffixed keys.
 * - "guest" uses keys suffixed with ":guest".
 * - "account" uses keys suffixed with ":account:<account id>", so two accounts
 *   on the same browser do not share a profile either.
 */
function profileScope(auth: AuthState | null = getAuth()): string {
  if (auth?.mode === "account") return `account:${auth.userId ?? ""}`;
  if (auth?.mode === "guest") return "guest";
  return "";
}

function profileKey(base: string): string {
  const scope = profileScope();
  return scope ? `${base}:${scope}` : base;
}

export function getProfile(): Profile {
  return {
    name: localStorage.getItem(profileKey(NAME_KEY)) || "Guest Wanderer",
    avatar: localStorage.getItem(profileKey(AVATAR_KEY)) || "",
    preset: (localStorage.getItem(profileKey(PRESET_KEY)) as AvatarPreset) || "knight",
  };
}

/** True when the current sign-in mode has no saved profile yet. */
export function hasProfile(): boolean {
  return Boolean(localStorage.getItem(profileKey(NAME_KEY)));
}

/** Saves to the profile of the current sign-in mode (call `setAuth` first). */
export function saveProfile(profile: Profile) {
  localStorage.setItem(profileKey(NAME_KEY), profile.name);
  localStorage.setItem(profileKey(AVATAR_KEY), profile.avatar);
  localStorage.setItem(profileKey(PRESET_KEY), profile.preset);
}

/** Default profile for a guest, applied once (call `setAuth("guest")` first). */
export function applyGuestProfile() {
  if (hasProfile()) return;
  saveProfile({ name: "Guest Wanderer", avatar: "", preset: "scribe" });
}

/* ---------- notes ---------- */

export const NOTE_CATEGORIES = [
  "Azure Services",
  "Algorithms",
  "Databases",
  "General Study",
] as const;

function seedNotes(): Note[] {
  const now = Date.now();
  const excerpt =
    "To host a static website, we link our GitHub repository to the Azure Portal using Azure Static Web Apps and Azure Cosmos DB for storage.";
  return [
    {
      id: "n1",
      title: "Azure Static Web Apps Setup",
      category: "Azure Services",
      body: excerpt,
      tags: ["Azure"],
      updatedAt: now - 2 * 3600_000,
    },
    {
      id: "n2",
      title: "Cosmos DB Configuration",
      category: "Databases",
      body: excerpt,
      tags: ["CI/CD"],
      updatedAt: now - 2 * 3600_000,
    },
    {
      id: "n3",
      title: "Serverless API & GitHub Actions",
      category: "Azure Services",
      body: excerpt,
      tags: ["Database"],
      updatedAt: now - 5 * 3600_000,
    },
    {
      id: "n4",
      title: "Markdown Guide for Notes",
      category: "General Study",
      body: excerpt,
      tags: ["Dev"],
      updatedAt: now - 26 * 3600_000,
    },
    {
      id: "n5",
      title: "Big-O Cheat Sheet",
      category: "Algorithms",
      body: "Quick recall for common complexities: O(1) hash lookups, O(log n) balanced trees and binary search, O(n) linear scans, O(n log n) efficient sorts like merge sort.",
      tags: ["Algorithms"],
      updatedAt: now - 30 * 3600_000,
    },
    {
      id: "n6",
      title: "SQL vs NoSQL Trade-offs",
      category: "Databases",
      body: "Relational databases shine with structured schemas, joins and ACID guarantees. Document stores like Cosmos DB favour flexible schemas and horizontal scale.",
      tags: ["Database"],
      updatedAt: now - 50 * 3600_000,
    },
  ];
}

export function getNotes(): Note[] {
  try {
    const raw = localStorage.getItem(NOTES_KEY);
    if (!raw) {
      const seed = seedNotes();
      localStorage.setItem(NOTES_KEY, JSON.stringify(seed));
      return seed;
    }
    return JSON.parse(raw) as Note[];
  } catch {
    return seedNotes();
  }
}

export function saveNotes(notes: Note[]) {
  localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
}

export function addNote(
  input: Pick<Note, "title" | "category" | "body" | "tags" | "attachment" | "dueAt" | "remindMinutes">,
): Note {
  const note: Note = { ...input, id: `n_${Date.now()}`, updatedAt: Date.now() };
  saveNotes([note, ...getNotes()]);
  return note;
}

export function deleteNote(id: string) {
  saveNotes(getNotes().filter((n) => n.id !== id));
}

/** Star or unstar a note, or move it to / out of the trash (local and guest sessions). */
export function updateNote(
  id: string,
  patch: {
    favorite?: boolean;
    trashed?: boolean;
    dueAt?: number | null;
    remindMinutes?: number | null;
  },
): Note {
  const notes = getNotes();
  const index = notes.findIndex((n) => n.id === id);
  const current = notes[index];
  if (!current) throw new Error("Note not found.");
  const next: Note = {
    ...current,
    ...(patch.favorite === undefined ? {} : { favorite: patch.favorite }),
    ...(patch.trashed === undefined ? {} : { deletedAt: patch.trashed ? Date.now() : null }),
    ...(patch.dueAt === undefined
      ? patch.remindMinutes === undefined
        ? {}
        : { remindMinutes: patch.remindMinutes }
      : patch.dueAt === null
        ? { dueAt: null, remindMinutes: null }
        : { dueAt: patch.dueAt, remindMinutes: patch.remindMinutes ?? current.remindMinutes ?? 60 }),
  };
  notes[index] = next;
  saveNotes(notes);
  return next;
}

/* ---------- custom folders (local and guest sessions) ---------- */

export function getLocalFolders(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(FOLDERS_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function saveLocalFolders(folders: string[]) {
  localStorage.setItem(FOLDERS_KEY, JSON.stringify(folders));
}

/** Built-in folders this browser's local/guest user has deleted. */
export function getLocalHiddenFolders(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(HIDDEN_FOLDERS_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function saveLocalHiddenFolders(folders: string[]) {
  localStorage.setItem(HIDDEN_FOLDERS_KEY, JSON.stringify(folders));
}

/** Strip lightweight markdown for card excerpts. */
export function excerptOf(body: string, max = 120): string {
  const plain = body
    .replace(/[*_`>#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > max ? `${plain.slice(0, max).trimEnd()}…` : plain;
}
