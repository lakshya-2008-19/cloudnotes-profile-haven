"use strict";

const { HttpError } = require("./notes");

const TABLE = "cn_profiles";
const PRESETS = ["knight", "scholar", "wizard", "scribe"];
const MAX_NAME = 40;
const MAX_AVATAR_CHARS = 400000;
const AVATAR_RE = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

function parseProfile(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new HttpError(400, "Request body must be a JSON object.");
  }
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name) throw new HttpError(400, "Display name cannot be empty.");
  if (name.length > MAX_NAME) {
    throw new HttpError(400, `Display name must be ${MAX_NAME} characters or fewer.`);
  }
  if (!PRESETS.includes(input.preset)) throw new HttpError(400, "Unknown avatar preset.");

  const avatar = input.avatar === undefined || input.avatar === null ? "" : input.avatar;
  if (typeof avatar !== "string") throw new HttpError(400, "Avatar is invalid.");
  if (avatar.length > MAX_AVATAR_CHARS) {
    throw new HttpError(413, "That photo is too large. Choose a smaller image.");
  }
  if (avatar !== "" && !AVATAR_RE.test(avatar)) {
    throw new HttpError(400, "Avatar must be a PNG, JPEG, WebP or GIF image.");
  }
  return { name, preset: input.preset, avatar };
}

function toApiProfile(row) {
  return { name: row.display_name, preset: row.preset, avatar: row.avatar ?? "" };
}

function createProfilesService(supabase) {
  return {
    /** The caller's profile, or null when none has been saved yet. */
    async get(userId) {
      const { data, error } = await supabase
        .from(TABLE)
        .select("*")
        .eq("owner_id", userId)
        .maybeSingle();
      if (error) throw error;
      return data ? toApiProfile(data) : null;
    },

    async save(userId, input) {
      const profile = parseProfile(input);
      const { data, error } = await supabase
        .from(TABLE)
        .upsert(
          {
            owner_id: userId,
            display_name: profile.name,
            preset: profile.preset,
            avatar: profile.avatar,
          },
          { onConflict: "owner_id" },
        )
        .select()
        .single();
      if (error) throw error;
      return toApiProfile(data);
    },
  };
}

module.exports = { PRESETS, TABLE, createProfilesService, parseProfile };
