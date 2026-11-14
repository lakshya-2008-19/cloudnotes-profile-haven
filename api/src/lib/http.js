"use strict";

const { HttpError, parsePrincipal } = require("./notes");
const { getSupabase } = require("./supabase");

/**
 * Wrap a handler with sign-in checks and uniform JSON errors.
 * Static Web Apps already blocks anonymous calls via staticwebapp.config.json; this is the
 * second line of defence, and the only place the user id is derived.
 * `run` receives `{ request, principal, supabase }`.
 */
function protectedHandler(run) {
  return async (request, context) => {
    try {
      const principal = parsePrincipal(request.headers.get("x-ms-client-principal"));
      if (!principal) return { status: 401, jsonBody: { error: "Sign in to use CloudNotes." } };
      return await run({ request, principal, supabase: getSupabase() });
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

module.exports = { protectedHandler, readJson };
