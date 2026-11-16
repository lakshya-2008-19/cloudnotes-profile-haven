"use strict";

/**
 * Per-account custom folders. Built-in folders live in the app; these are the extra ones a
 * person creates, plus which built-in folders they deleted. Notes keep a folder by name (their
 * `category`); deleting a folder moves its notes to General Study instead of deleting them.
 */

const { CATEGORIES, HttpError, normalizeFolderName, TABLE } = require("./notes");

const FOLDERS_TABLE = "cn_folders";
const FALLBACK_FOLDER = "General Study";
const MAX_FOLDERS = 50;

/** Case-insensitive match against the built-in folders; returns the built-in spelling or null. */
function builtInName(name) {
  return CATEGORIES.find((folder) => folder.toLowerCase() === name.toLowerCase()) ?? null;
}

/**
 * `cn_folders` holds two kinds of rows per account: the folders the person created, and
 * (with `hidden = true`) built-in folders they deleted so they stay out of sight.
 */
function createFoldersService(supabase) {
  async function rows(userId) {
    const { data, error } = await supabase
      .from(FOLDERS_TABLE)
      .select("name, hidden")
      .eq("owner_id", userId)
      .order("created_at", { ascending: true })
      .limit(MAX_FOLDERS + CATEGORIES.length + 1);
    if (error) throw error;
    return data ?? [];
  }

  async function state(userId) {
    const all = await rows(userId);
    return {
      folders: all.filter((row) => !row.hidden).map((row) => row.name),
      hidden: all.filter((row) => row.hidden).map((row) => row.name),
    };
  }

  async function dropRow(userId, name) {
    const { error } = await supabase
      .from(FOLDERS_TABLE)
      .delete()
      .eq("owner_id", userId)
      .eq("name", name);
    if (error) throw error;
  }

  return {
    state,

    async list(userId) {
      return (await state(userId)).folders;
    },

    async add(userId, input) {
      const requested = normalizeFolderName(input?.name);
      const builtIn = builtInName(requested);
      const { folders, hidden } = await state(userId);

      if (builtIn) {
        // A built-in folder can only be "created" again if the person had deleted it.
        if (!hidden.includes(builtIn)) {
          throw new HttpError(409, "You already have a folder with that name.");
        }
        await dropRow(userId, builtIn);
        return builtIn;
      }

      const name = requested;
      if (folders.some((folder) => folder.toLowerCase() === name.toLowerCase())) {
        throw new HttpError(409, "You already have a folder with that name.");
      }
      if (folders.length >= MAX_FOLDERS) {
        throw new HttpError(400, `You can have at most ${MAX_FOLDERS} custom folders.`);
      }
      const { error } = await supabase.from(FOLDERS_TABLE).insert({ owner_id: userId, name });
      if (error) {
        if (error.code === "23505") {
          throw new HttpError(409, "You already have a folder with that name.");
        }
        throw error;
      }
      return name;
    },

    /**
     * Deletes a folder. Its notes (trashed ones too) are kept and moved to General Study, which
     * itself cannot be deleted. Built-in folders are hidden rather than removed. Resolves with
     * how many notes were moved.
     */
    async remove(userId, rawName) {
      const requested = normalizeFolderName(rawName);
      const builtIn = builtInName(requested);
      const name = builtIn ?? requested;
      if (name === FALLBACK_FOLDER) {
        throw new HttpError(400, `${FALLBACK_FOLDER} cannot be deleted. Deleted folders' notes go there.`);
      }

      const { data: moved, error } = await supabase
        .from(TABLE)
        .update({ category: FALLBACK_FOLDER })
        .eq("owner_id", userId)
        .eq("category", name)
        .select("id");
      if (error) throw error;

      await dropRow(userId, name);
      if (builtIn) {
        const { error: hideError } = await supabase
          .from(FOLDERS_TABLE)
          .insert({ owner_id: userId, name, hidden: true });
        if (hideError) throw hideError;
      }
      return (moved ?? []).length;
    },
  };
}

module.exports = { createFoldersService };
