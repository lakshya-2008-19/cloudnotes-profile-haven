"use strict";

const { createClient } = require("@supabase/supabase-js");

let client;

/** Application settings often pick up stray spaces or line breaks when pasted. */
function readSettings(env = process.env) {
  const url = String(env.SUPABASE_URL ?? "")
    .trim()
    .replace(/\/+$/, "");
  const key = String(env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  return { url, key };
}

/** True when both Static Web Apps application settings are present. */
function isSupabaseConfigured(env = process.env) {
  const { url, key } = readSettings(env);
  return Boolean(url && key);
}

/**
 * Describe problems with the two settings without revealing either value
 * (used by /api/health to help debug a deployment).
 */
function describeSettings(env = process.env) {
  const rawUrl = String(env.SUPABASE_URL ?? "");
  const rawKey = String(env.SUPABASE_SERVICE_ROLE_KEY ?? "");
  const { url, key } = readSettings(env);
  const hints = [];
  if (rawUrl !== rawUrl.trim() || /\s/.test(url)) hints.push("url_has_whitespace");
  if (url && !/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(url))
    hints.push("url_unexpected_shape");
  if (rawKey !== rawKey.trim() || /\s/.test(key)) hints.push("key_has_whitespace");
  if (/^["'].*["']$/.test(key) || /^["'].*["']$/.test(url)) hints.push("value_wrapped_in_quotes");
  if (key && !/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(key) && !/^sb_secret_/.test(key)) {
    hints.push("key_unexpected_shape");
  }
  if (key.length > 0 && key.length < 40) hints.push("key_too_short");
  return { urlLength: url.length, keyLength: key.length, hints };
}

/**
 * Server-side Supabase client. It uses the service-role key, which bypasses row-level
 * security, so the key must only ever live in the Static Web Apps "Environment variables"
 * (application settings) and every query must be scoped to the signed-in user.
 */
function getSupabase(env = process.env) {
  if (!isSupabaseConfigured(env)) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY application setting.");
  }
  if (!client) {
    const { url, key } = readSettings(env);
    client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      // supabase-js needs a WebSocket implementation to start; Node 20 (the Static Web Apps
      // managed API runtime) has no global WebSocket, so provide one. Realtime is never used.
      realtime: { transport: require("ws") },
    });
  }
  return client;
}

module.exports = { describeSettings, getSupabase, isSupabaseConfigured, readSettings };
