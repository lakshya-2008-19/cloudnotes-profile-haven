"use strict";

const { app } = require("@azure/functions");
const {
  HttpError,
  checkSupabase,
  createNotesService,
  parsePrincipal,
  safeDetail,
} = require("../lib/notes");
const { describeSettings, getSupabase, isSupabaseConfigured } = require("../lib/supabase");

/**
 * Wrap a handler with sign-in checks and uniform JSON errors.
 * Static Web Apps already blocks anonymous calls via staticwebapp.config.json; this is the
 * second line of defence, and the only place the user id is derived.
 */
function protectedHandler(run) {
  return async (request, context) => {
    try {
      const principal = parsePrincipal(request.headers.get("x-ms-client-principal"));
      if (!principal) return { status: 401, jsonBody: { error: "Sign in to use your notes." } };
      const service = createNotesService(getSupabase());
      return await run({ request, service, principal });
    } catch (error) {
      if (error instanceof HttpError) {
        return { status: error.status, jsonBody: { error: error.message } };
      }
      context.error("CloudNotes API error", error);
      return { status: 500, jsonBody: { error: "Something went wrong. Please try again." } };
    }
  };
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.");
  }
}

app.http("notes", {
  methods: ["GET", "POST"],
  authLevel: "anonymous", // sign-in is enforced by Static Web Apps + parsePrincipal
  route: "notes",
  handler: protectedHandler(async ({ request, service, principal }) => {
    if (request.method === "POST") {
      const note = await service.create(principal.userId, await readJson(request));
      return { status: 201, jsonBody: { note } };
    }
    return { status: 200, jsonBody: { notes: await service.list(principal.userId) } };
  }),
});

app.http("noteById", {
  methods: ["DELETE"],
  authLevel: "anonymous",
  route: "notes/{id}",
  handler: protectedHandler(async ({ request, service, principal }) => {
    await service.remove(principal.userId, request.params.id);
    return { status: 204 };
  }),
});

// Lets you confirm a deployment is wired up without exposing any secret values.
// `database` / `storage` report ok, bad_key, table_missing, unreachable or error.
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
      checks = { database: "error", storage: "error", databaseDetail: detail };
    }
    const ok = checks.database === "ok" && checks.storage === "ok";
    const settings = ok ? undefined : describeSettings();
    return { status: 200, jsonBody: { ok, supabaseConfigured, ...checks, settings } };
  },
});
