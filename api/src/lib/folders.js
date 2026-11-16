"use strict";

/**
 * Per-account custom folders. Built-in folders live in the app; these are the extra ones a
 * person creates. Notes keep a folder by name (their `category`), so removing a folder moves
 * any notes still in it (trashed ones too) to General Study instead of deleting them.
 */

const { CATEGORIES, HttpError, normalizeFolderName, TABLE } = require("./notes");

const FOLDERS_TABLE = "cn_folders";
const FALLBACK_FOLDER = "General Study";
const MAX_FOLDERS = 50;

function createFoldersService(supabase) {
  async function list(userId) {
    const { data, error } = await supabase
      .from(FOLDERS_TABLE)
      .select("name")
      .eq("owner_id", userId)
      .order("created_at", { ascending: true })
      .limit(MAX_FOLDERS + 1);
    if (error) throw error;
    return (data ?? []).map((row) => row.name);
  }

  return {
    list,

    async add(userId, input) {
      const name = normalizeFolderName(input?.name);
      const existing = await list(userId);
      const taken = [...CATEGORIES, ...existing].some(
        (folder) => folder.toLowerCase() === name.toLowerCase(),
      );
      if (taken) throw new HttpError(409, "You already have a folder with that name.");
      if (existing.length >= MAX_FOLDERS) {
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

    /** Removes the folder; its notes are kept and moved to General Study. Returns how many moved. */
    async remove(userId, rawName) {
      const name = normalizeFolderName(rawName);
      const { data: moved, error } = await supabase
        .from(TABLE)
        .update({ category: FALLBACK_FOLDER })
        .eq("owner_id", userId)
        .eq("category", name)
        .select("id");
      if (error) throw error;
      const { error: deleteError } = await supabase
        .from(FOLDERS_TABLE)
        .delete()
        .eq("owner_id", userId)
        .eq("name", name);
      if (deleteError) throw deleteError;
      return (moved ?? []).length;
    },
  };
}

module.exports = { createFoldersService };
