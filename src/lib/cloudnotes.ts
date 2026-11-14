import type { NoteAttachment } from "@/lib/note-attachments";

/**
 * Data layer for CloudNotes.
 * - Profile (name, avatar) always lives in localStorage.
 * - Notes live in localStorage for "local" and "guest" sessions. Signed-in Azure sessions use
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
}

export interface Profile {
  name: string;
  /** Base64 data URL of an uploaded photo; empty string means "use preset". */
  avatar: string;
  preset: AvatarPreset;
}

/**
 * - "azure": a real Azure Static Web Apps sign-in; notes are stored through /api (Supabase).
 * - "local": the Knight ID/password form, a local-only mock; notes stay in this browser.
 * - "guest": "Continue as Guest"; notes stay in this browser.
 */
export type AuthMode = "azure" | "local" | "guest";
export interface AuthState {
  mode: AuthMode;
  at: number;
  /** Static Web Apps user id; present for "azure" sessions so profiles stay per account. */
  userId?: string;
}

/** The signed-in user as reported by Static Web Apps at /.auth/me. */
export interface AzurePrincipal {
  userId: string;
  userDetails: string;
  identityProvider: string;
}

const AUTH_KEY = "cnAuth";
const NAME_KEY = "userName";
const AVATAR_KEY = "userAvatar";
const PRESET_KEY = "userAvatarPreset";
const NOTES_KEY = "cloudNotes";

/* ---------- auth ---------- */

export function getAuth(): AuthState | null {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthState;
    return parsed.mode === "azure" || parsed.mode === "local" || parsed.mode === "guest"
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

export function clearAuth() {
  localStorage.removeItem(AUTH_KEY);
}

/**
 * Ask Static Web Apps who is signed in. Returns null when nobody is, or when the endpoint
 * does not exist (plain `vite dev` without the SWA CLI).
 */
export async function fetchAzurePrincipal(): Promise<AzurePrincipal | null> {
  try {
    const response = await fetch("/.auth/me", { credentials: "same-origin" });
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      clientPrincipal?: Partial<AzurePrincipal> | null;
    };
    const principal = payload.clientPrincipal;
    if (!principal || typeof principal.userId !== "string" || !principal.userId) return null;
    return {
      userId: principal.userId,
      userDetails: typeof principal.userDetails === "string" ? principal.userDetails : "",
      identityProvider:
        typeof principal.identityProvider === "string" ? principal.identityProvider : "",
    };
  } catch {
    return null;
  }
}

/** Record a real Azure sign-in locally and use its email/name for first-time profiles. */
export function applyAzureSession(principal: AzurePrincipal) {
  setAuth("azure", principal.userId);
  if (!localStorage.getItem(profileKey(NAME_KEY)) && principal.userDetails) {
    saveProfile({ name: principal.userDetails, avatar: "", preset: "knight" });
  }
}

/** End the session. Azure sessions must also be closed on the Static Web Apps side. */
export function signOut(mode: AuthMode | undefined) {
  clearAuth();
  window.location.assign(
    mode === "azure" ? "/.auth/logout?post_logout_redirect_uri=/login" : "/login",
  );
}

/* ---------- profile (localStorage, one profile per sign-in mode) ---------- */

/**
 * Each sign-in mode keeps its own profile so changing your photo or name in one mode does not
 * change the others:
 * - "local" (Knight ID form) uses the original, unsuffixed keys.
 * - "guest" uses keys suffixed with ":guest".
 * - "azure" uses keys suffixed with ":azure:<Static Web Apps user id>", so two Azure accounts
 *   on the same browser do not share a profile either.
 */
function profileScope(auth: AuthState | null = getAuth()): string {
  if (auth?.mode === "azure") return `azure:${auth.userId ?? ""}`;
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
  input: Pick<Note, "title" | "category" | "body" | "tags" | "attachment">,
): Note {
  const note: Note = { ...input, id: `n_${Date.now()}`, updatedAt: Date.now() };
  saveNotes([note, ...getNotes()]);
  return note;
}

export function deleteNote(id: string) {
  saveNotes(getNotes().filter((n) => n.id !== id));
}

/** Strip lightweight markdown for card excerpts. */
export function excerptOf(body: string, max = 120): string {
  const plain = body
    .replace(/[*_`>#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return plain.length > max ? `${plain.slice(0, max).trimEnd()}…` : plain;
}
