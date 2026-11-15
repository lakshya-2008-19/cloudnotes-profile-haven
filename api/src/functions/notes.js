"use strict";

const { app } = require("@azure/functions");
const { checkSupabase, createNotesService, safeDetail } = require("../lib/notes");
const { protectedHandler, readJson } = require("../lib/http");
const { describeSettings, getSupabase, isSupabaseConfigured } = require("../lib/supabase");

app.http("notes", {
  methods: ["GET", "POST"],
  authLevel: "anonymous", // sign-in is enforced by protectedHandler (CloudNotes session token)
  route: "notes",
  handler: protectedHandler(async ({ request, principal, supabase }) => {
    const service = createNotesService(supabase);
    if (request.method === "POST") {
      const note = await service.create(principal.userId, await readJson(request));
      return { status: 201, jsonBody: { note } };
    }
    return { status: 200, jsonBody: { notes: await service.list(principal.userId) } };
  }),
});

app.http("noteById", {
  methods: ["PATCH", "DELETE"],
  authLevel: "anonymous",
  route: "notes/{id}",
  handler: protectedHandler(async ({ request, principal, supabase }) => {
    const service = createNotesService(supabase);
    if (request.method === "PATCH") {
      const note = await service.update(principal.userId, request.params.id, await readJson(request));
      return { status: 200, jsonBody: { note } };
    }
    await service.remove(principal.userId, request.params.id);
    return { status: 204 };
  }),
});

// Lets you confirm a deployment is wired up without exposing any secret values.
// `database` / `storage` / `profiles` / `accounts` / `folders` report ok, bad_key, table_missing, unreachable or error.
app.http("health", {
  methods: ["GET"],
  authLevel: "anonymous",
  route: "health",
  handler: async () => {
    const supabaseConfigured = isSupabaseConfigured();
    if (!supabaseConfigured) return { status: 200, jsonBody: { ok: false, supabaseConfigured } };
    let checks;
    try {
      checks = await checkSupabase(getSupabase());
    } catch (error) {
      // The client itself failed to start (for example a missing WebSocket on Node 20).
      const detail = safeDetail(error);
      checks = { database: "error", storage: "error", profiles: "error", accounts: "error", folders: "error", databaseDetail: detail };
    }
    const ok = checks.database === "ok" && checks.storage === "ok" && checks.profiles === "ok" &&
      checks.accounts === "ok" &&
      checks.folders === "ok";
    const settings = ok ? undefined : describeSettings();
    return { status: 200, jsonBody: { ok, supabaseConfigured, ...checks, settings } };
  },
});
