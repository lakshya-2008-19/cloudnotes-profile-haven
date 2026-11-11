import type { NoteAttachment } from "@/lib/note-attachments";

/**
 * Local-only data layer for CloudNotes.
 * Profile and notes live in localStorage; nothing leaves the browser.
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

export type AuthMode = "azure" | "guest";
export interface AuthState {
  mode: AuthMode;
  at: number;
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
    return parsed.mode === "azure" || parsed.mode === "guest" ? parsed : null;
  } catch {
    return null;
  }
}

export function setAuth(mode: AuthMode) {
  localStorage.setItem(AUTH_KEY, JSON.stringify({ mode, at: Date.now() } satisfies AuthState));
}

export function clearAuth() {
  localStorage.removeItem(AUTH_KEY);
}

/* ---------- profile (localStorage: userName / userAvatar / preset) ---------- */

export function getProfile(): Profile {
  return {
    name: localStorage.getItem(NAME_KEY) || "Guest Wanderer",
    avatar: localStorage.getItem(AVATAR_KEY) || "",
    preset: (localStorage.getItem(PRESET_KEY) as AvatarPreset) || "knight",
  };
}

export function saveProfile(profile: Profile) {
  localStorage.setItem(NAME_KEY, profile.name);
  localStorage.setItem(AVATAR_KEY, profile.avatar);
  localStorage.setItem(PRESET_KEY, profile.preset);
}

/** Default profile applied when continuing as a guest. */
export function applyGuestProfile() {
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
    { id: "n1", title: "Azure Static Web Apps Setup", category: "Azure Services", body: excerpt, tags: ["Azure"], updatedAt: now - 2 * 3600_000 },
    { id: "n2", title: "Cosmos DB Configuration", category: "Databases", body: excerpt, tags: ["CI/CD"], updatedAt: now - 2 * 3600_000 },
    { id: "n3", title: "Serverless API & GitHub Actions", category: "Azure Services", body: excerpt, tags: ["Database"], updatedAt: now - 5 * 3600_000 },
    { id: "n4", title: "Markdown Guide for Notes", category: "General Study", body: excerpt, tags: ["Dev"], updatedAt: now - 26 * 3600_000 },
    { id: "n5", title: "Big-O Cheat Sheet", category: "Algorithms", body: "Quick recall for common complexities: O(1) hash lookups, O(log n) balanced trees and binary search, O(n) linear scans, O(n log n) efficient sorts like merge sort.", tags: ["Algorithms"], updatedAt: now - 30 * 3600_000 },
    { id: "n6", title: "SQL vs NoSQL Trade-offs", category: "Databases", body: "Relational databases shine with structured schemas, joins and ACID guarantees. Document stores like Cosmos DB favour flexible schemas and horizontal scale.", tags: ["Database"], updatedAt: now - 50 * 3600_000 },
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
  const plain = body.replace(/[*_`>#]/g, "").replace(/\s+/g, " ").trim();
  return plain.length > max ? `${plain.slice(0, max).trimEnd()}…` : plain;
}
