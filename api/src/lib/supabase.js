"use strict";

const { createClient } = require("@supabase/supabase-js");

let client;

/** True when both Static Web Apps application settings are present. */
function isSupabaseConfigured(env = process.env) {
  return Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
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
    client = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

module.exports = { getSupabase, isSupabaseConfigured };
