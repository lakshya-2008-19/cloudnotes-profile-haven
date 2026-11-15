/**
 * Folder helpers shared by the dashboard, the sidebar and the note form.
 * Keep the name rules in sync with `normalizeFolderName` in api/src/lib/notes.js.
 */

export const FOLDER_NAME_MAX = 30;
const FOLDER_NAME_RE = /^[\p{L}\p{N} &_.,'()+-]+$/u;

/** Trim and tidy a folder name; returns an error message instead when it is not allowed. */
export function checkFolderName(value: string): { name: string } | { error: string } {
  const name = value.trim().replace(/\s+/g, " ");
  if (!name) return { error: "Give the folder a name." };
  if (name.length > FOLDER_NAME_MAX) {
    return { error: `Folder names can be at most ${FOLDER_NAME_MAX} characters.` };
  }
  if (!FOLDER_NAME_RE.test(name)) {
    return { error: "Use letters, numbers, spaces and & _ . , ' ( ) + - only." };
  }
  return { name };
}

export function sameFolder(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/**
 * Every folder to show: the built-in ones, then the account's own, then any folder a note
 * still points at (so a note is never hidden if its folder record is missing).
 */
export function listFolders(
  builtIn: readonly string[],
  custom: readonly string[],
  noteCategories: readonly string[],
): string[] {
  const result: string[] = [];
  for (const name of [...builtIn, ...custom, ...noteCategories]) {
    if (!result.some((existing) => sameFolder(existing, name))) result.push(name);
  }
  return result;
}

export interface FolderTone {
  icon: string;
  chip: string;
}

const TONES: FolderTone[] = [
  { icon: "text-folder-blue", chip: "bg-folder-blue/10 text-folder-blue" },
  { icon: "text-folder-purple", chip: "bg-folder-purple/10 text-folder-purple" },
  { icon: "text-folder-green", chip: "bg-folder-green/10 text-folder-green" },
  { icon: "text-folder-amber", chip: "bg-folder-amber/10 text-folder-amber" },
];

const BUILT_IN_TONES: Record<string, number> = {
  "Azure Services": 0,
  Algorithms: 1,
  Databases: 2,
  "General Study": 3,
};

/** Built-in folders keep their colours; custom ones get a stable colour from their name. */
export function folderTone(name: string): FolderTone {
  const fixed = BUILT_IN_TONES[name];
  if (fixed !== undefined) return TONES[fixed] as FolderTone;
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length] as FolderTone;
}
