"use strict";

/**
 * CloudNotes notes service (pure logic, no Azure Functions imports).
 *
 * The Supabase client is injected so the same code runs in Azure Functions and in tests.
 * Every query is scoped to `owner_id`, which comes from the CloudNotes session token
 * (see accounts.js), never from the request body.
 */

const crypto = require("node:crypto");

const TABLE = "cn_notes";
const BUCKET = "note-attachments";
const PROFILES_TABLE = "cn_profiles";
const SIGNED_URL_SECONDS = 60 * 60;
const LIST_LIMIT = 500;

// Keep these rules in sync with src/lib/note-attachments.ts (the SWA API deploys on its own,
// so it cannot import from the app source).
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
};
const ATTACHMENT_EXTENSIONS = [".pdf", ".doc", ".docx", ".ppt", ".pptx", ...Object.keys(IMAGE_TYPES)];
const CATEGORIES = ["Azure Services", "Algorithms", "Databases", "General Study"];
const MAX_FOLDER_NAME = 30;
const FOLDER_NAME_RE = /^[\p{L}\p{N} &_.,'()+-]+$/u;

const MAX_TITLE = 200;
const MAX_BODY = 20000;
const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 40;

// Deadline reminders: how long before the deadline the person wants to be reminded (minutes).
// Keep in sync with REMIND_OPTIONS in src/lib/reminders.ts.
const REMIND_MINUTES = [0, 15, 60, 1440, 2880];
const DEFAULT_REMIND_MINUTES = 60;
const MIN_DUE = Date.UTC(2000, 0, 1);
const MAX_DUE = Date.UTC(2100, 0, 1);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

/* ---------- validation ---------- */

/** Folder names are what notes use as their category; built-ins and custom ones alike. */
function normalizeFolderName(value) {
  const name = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!name || name.length > MAX_FOLDER_NAME || !FOLDER_NAME_RE.test(name)) {
    throw new HttpError(
      400,
      `Folder names are 1 to ${MAX_FOLDER_NAME} characters: letters, numbers, spaces and & _ . , ' ( ) + - only.`,
    );
  }
  return name;
}

function safeFileName(name) {
  const base = String(name).split(/[\\/]/).pop() || "";
  const cleaned = base
    .replace(/[^A-Za-z0-9._ -]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(-120);
}

function hasExpectedSignature(buffer, extension) {
  if (extension === ".pdf") return buffer.subarray(0, 4).toString("latin1") === "%PDF";
  if (extension === ".docx" || extension === ".pptx") return buffer[0] === 0x50 && buffer[1] === 0x4b; // "PK" zip container
  if (extension === ".png") return buffer.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  if (extension === ".jpg" || extension === ".jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (extension === ".gif") return buffer.subarray(0, 4).toString("latin1") === "GIF8";
  if (extension === ".webp") {
    return buffer.subarray(0, 4).toString("latin1") === "RIFF" && buffer.subarray(8, 12).toString("latin1") === "WEBP";
  }
  if (extension === ".doc" || extension === ".ppt") {
    return buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0; // OLE2
  }
  return false;
}

function parseAttachment(raw) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "object") throw new HttpError(400, "Attachment is invalid.");

  const name = safeFileName(raw.name ?? "");
  const dot = name.lastIndexOf(".");
  const extension = dot >= 0 ? name.slice(dot).toLowerCase() : "";
  if (!ATTACHMENT_EXTENSIONS.includes(extension)) {
    throw new HttpError(400, "Choose a PDF, Word, PowerPoint or image file (.pdf, .doc, .docx, .ppt, .pptx, .png, .jpg, .gif or .webp).");
  }

  const match = /^data:[^;,]*(?:;[^;,]*)*;base64,([A-Za-z0-9+/=\s]+)$/.exec(
    String(raw.dataUrl ?? ""),
  );
  if (!match) throw new HttpError(400, "Attachment data is invalid.");

  const bytes = Buffer.from(match[1], "base64");
  if (bytes.length === 0) throw new HttpError(400, "Attachment is empty.");
  if (bytes.length > MAX_ATTACHMENT_BYTES) {
    throw new HttpError(413, "This file is too large. Choose a file under 10 MB.");
  }
  if (!hasExpectedSignature(bytes, extension)) {
    throw new HttpError(400, "The file contents do not match its type.");
  }

  return { name, extension, bytes };
}

function checkDue(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < MIN_DUE || value > MAX_DUE) {
    throw new HttpError(400, "Choose a valid deadline date and time.");
  }
  return Math.round(value);
}

function checkRemind(value) {
  if (!REMIND_MINUTES.includes(value)) throw new HttpError(400, "Choose how long before the deadline to be reminded.");
  return value;
}

function parseNewNote(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new HttpError(400, "Request body must be a JSON object.");
  }

  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (!title) throw new HttpError(400, "Give your note a title before saving.");
  if (title.length > MAX_TITLE)
    throw new HttpError(400, `Title must be ${MAX_TITLE} characters or fewer.`);

  const category = normalizeFolderName(input.category);

  const body = typeof input.body === "string" ? input.body.trim() : "";
  if (body.length > MAX_BODY)
    throw new HttpError(400, `Note body must be ${MAX_BODY} characters or fewer.`);

  const rawTags = input.tags === undefined ? [] : input.tags;
  if (!Array.isArray(rawTags) || rawTags.some((tag) => typeof tag !== "string")) {
    throw new HttpError(400, "Tags must be a list of text values.");
  }
  const tags = rawTags
    .map((tag) => tag.trim().replace(/^#/, "").trim())
    .filter(Boolean)
    .slice(0, MAX_TAGS)
    .map((tag) => tag.slice(0, MAX_TAG_LENGTH));

  const dueAt =
    input.dueAt === undefined || input.dueAt === null ? null : checkDue(input.dueAt);
  let remindMinutes = null;
  if (dueAt !== null) {
    remindMinutes =
      input.remindMinutes === undefined ? DEFAULT_REMIND_MINUTES : checkRemind(input.remindMinutes);
  }

  return {
    title,
    category,
    body,
    tags,
    attachment: parseAttachment(input.attachment),
    dueAt,
    remindMinutes,
  };
}

/* ---------- service ---------- */

function ownerFolder(userId) {
  return userId.replace(/[^A-Za-z0-9_-]/g, "_");
}

function toApiNote(row, signedUrl) {
  const note = {
    id: row.id,
    title: row.title,
    category: row.category,
    body: row.body,
    tags: row.tags ?? [],
    updatedAt: Date.parse(row.updated_at),
    favorite: Boolean(row.favorite),
    deletedAt: row.deleted_at ? Date.parse(row.deleted_at) : null,
    dueAt: row.due_at ? Date.parse(row.due_at) : null,
    remindMinutes: row.due_at ? (row.remind_minutes ?? DEFAULT_REMIND_MINUTES) : null,
  };
  if (row.attachment_path && signedUrl) {
    note.attachment = { name: row.attachment_name, size: row.attachment_size, url: signedUrl };
  }
  return note;
}

function createNotesService(supabase) {
  async function signUrls(rows) {
    const paths = rows.map((row) => row.attachment_path).filter(Boolean);
    const urls = new Map();
    if (paths.length === 0) return urls;
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrls(paths, SIGNED_URL_SECONDS, { download: true });
    if (error) throw error;
    for (const entry of data ?? []) {
      if (entry.path && entry.signedUrl) urls.set(entry.path, entry.signedUrl);
    }
    return urls;
  }

  return {
    async list(userId) {
      const { data, error } = await supabase
        .from(TABLE)
        .select("*")
        .eq("owner_id", userId)
        .order("updated_at", { ascending: false })
        .limit(LIST_LIMIT);
      if (error) throw error;
      const rows = data ?? [];
      const urls = await signUrls(rows);
      return rows.map((row) => toApiNote(row, urls.get(row.attachment_path)));
    },

    async create(userId, input) {
      const note = parseNewNote(input);
      const id = crypto.randomUUID();

      let attachmentPath = null;
      if (note.attachment) {
        attachmentPath = `${ownerFolder(userId)}/${id}/${note.attachment.name}`;
        const { error } = await supabase.storage
          .from(BUCKET)
          .upload(attachmentPath, note.attachment.bytes, {
            // Images keep their real type so browsers can show them; documents stay generic (download only).
            contentType: IMAGE_TYPES[note.attachment.extension] ?? "application/octet-stream",
            upsert: false,
          });
        if (error) throw error;
      }

      const { data, error } = await supabase
        .from(TABLE)
        .insert({
          id,
          owner_id: userId,
          title: note.title,
          category: note.category,
          body: note.body,
          tags: note.tags,
          attachment_name: note.attachment ? note.attachment.name : null,
          attachment_path: attachmentPath,
          attachment_size: note.attachment ? note.attachment.bytes.length : null,
          // Only sent with a deadline, so notes still save before the reminders migration is run.
          ...(note.dueAt == null
            ? {}
            : {
                due_at: new Date(note.dueAt).toISOString(),
                remind_minutes: note.remindMinutes ?? DEFAULT_REMIND_MINUTES,
              }),
        })
        .select()
        .single();

      if (error) {
        if (attachmentPath) await supabase.storage.from(BUCKET).remove([attachmentPath]);
        throw error;
      }

      const urls = await signUrls([data]);
      return toApiNote(data, urls.get(data.attachment_path));
    },

    /** Star/unstar a note, move it to / out of the trash, or set/clear its deadline reminder. */
    async update(userId, id, patch) {
      if (!UUID_RE.test(id)) throw new HttpError(404, "Note not found.");
      if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
        throw new HttpError(400, "Request body must be a JSON object.");
      }
      const changes = {};
      if (patch.favorite !== undefined) {
        if (typeof patch.favorite !== "boolean") throw new HttpError(400, "Invalid favorite flag.");
        changes.favorite = patch.favorite;
      }
      if (patch.trashed !== undefined) {
        if (typeof patch.trashed !== "boolean") throw new HttpError(400, "Invalid trash flag.");
        changes.deleted_at = patch.trashed ? new Date().toISOString() : null;
      }
      if (patch.dueAt !== undefined || patch.remindMinutes !== undefined) {
        if (patch.dueAt === null) {
          changes.due_at = null; // clearing the deadline clears its reminder too
          changes.remind_minutes = null;
        } else {
          if (patch.dueAt !== undefined) changes.due_at = new Date(checkDue(patch.dueAt)).toISOString();
          if (patch.remindMinutes !== undefined) {
            changes.remind_minutes = checkRemind(patch.remindMinutes);
          } else if (patch.dueAt !== undefined) {
            changes.remind_minutes = DEFAULT_REMIND_MINUTES;
          }
        }
      }
      if (Object.keys(changes).length === 0) throw new HttpError(400, "Nothing to update.");

      const { data, error } = await supabase
        .from(TABLE)
        .update(changes)
        .eq("id", id)
        .eq("owner_id", userId)
        .select();
      if (error) throw error;
      if (!data || data.length === 0) throw new HttpError(404, "Note not found.");
      const urls = await signUrls(data);
      return toApiNote(data[0], urls.get(data[0].attachment_path));
    },

    async remove(userId, id) {
      if (!UUID_RE.test(id)) throw new HttpError(404, "Note not found.");
      const { data, error } = await supabase
        .from(TABLE)
        .delete()
        .eq("id", id)
        .eq("owner_id", userId)
        .select();
      if (error) throw error;
      if (!data || data.length === 0) throw new HttpError(404, "Note not found.");

      const paths = data.map((row) => row.attachment_path).filter(Boolean);
      if (paths.length > 0) await supabase.storage.from(BUCKET).remove(paths);
    },
  };
}

/**
 * Classify a Supabase failure into a short, secret-free code for the health check.
 */
function classifySupabaseError(error) {
  const text = `${error?.code ?? ""} ${error?.message ?? ""}`.toLowerCase();
  if (/invalid api key|invalid jwt|jwt|apikey|unauthorized|401/.test(text)) return "bad_key";
  if (
    /42p01|relation .* does not exist|could not find the table|schema cache|pgrst205/.test(text)
  ) {
    return "table_missing";
  }
  if (/fetch failed|enotfound|econnrefused|invalid url|network/.test(text)) return "unreachable";
  return "error";
}

/** Short, token-free description of an error for the health check. */
function safeDetail(error) {
  const name = String(error?.name ?? "Error").slice(0, 40);
  const message = String(error?.message ?? "")
    .replace(/[A-Za-z0-9._~+/=-]{24,}/g, "[redacted]")
    .replace(/\s+/g, " ")
    .slice(0, 140);
  return `${name}: ${message}`;
}

/** Probe the database and storage bucket; never returns secret values. */
async function checkSupabase(supabase) {
  const result = { database: "ok", storage: "ok", profiles: "ok", accounts: "ok", folders: "ok" };
  try {
    const { error } = await supabase.from(TABLE).select("id").limit(1);
    if (error) {
      result.database = classifySupabaseError(error);
      if (result.database === "error") result.databaseDetail = safeDetail(error);
    }
  } catch (error) {
    result.database = classifySupabaseError(error);
    if (result.database === "error") result.databaseDetail = safeDetail(error);
  }
  try {
    const { error } = await supabase.from(PROFILES_TABLE).select("owner_id").limit(1);
    if (error) result.profiles = classifySupabaseError(error);
  } catch (error) {
    result.profiles = classifySupabaseError(error);
  }
  try {
    const { error } = await supabase.from("cn_folders").select("name").limit(1);
    if (error) result.folders = classifySupabaseError(error);
  } catch (error) {
    result.folders = classifySupabaseError(error);
  }
  try {
    const users = await supabase.from("cn_users").select("id").limit(1);
    const sessions = await supabase.from("cn_sessions").select("token_hash").limit(1);
    const failed = users.error ?? sessions.error;
    if (failed) result.accounts = classifySupabaseError(failed);
  } catch (error) {
    result.accounts = classifySupabaseError(error);
  }
  try {
    const { error } = await supabase.storage.from(BUCKET).list("", { limit: 1 });
    if (error) result.storage = classifySupabaseError(error);
  } catch (error) {
    result.storage = classifySupabaseError(error);
  }
  return result;
}

module.exports = {
  checkSupabase,
  safeDetail,
  classifySupabaseError,
  BUCKET,
  CATEGORIES,
  HttpError,
  MAX_ATTACHMENT_BYTES,
  normalizeFolderName,
  TABLE,
  createNotesService,
  parseNewNote,
};
