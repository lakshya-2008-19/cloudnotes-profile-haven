"use strict";

const { HttpError } = require("./notes");
const { createAccountsService } = require("./accounts");
const { getSupabase } = require("./supabase");

/** Header that carries the CloudNotes session token (set by the browser after sign-in). */
const SESSION_HEADER = "x-cn-session";

/** Uniform JSON errors for every route. */
function withErrors(run) {
  return async (request, context) => {
    try {
      return await run(request, context);
    } catch (error) {
      if (error instanceof HttpError) {
        return { status: error.status, jsonBody: { error: error.message } };
      }
      context.error("CloudNotes API error", error);
      return { status: 500, jsonBody: { error: "Something went wrong. Please try again." } };
    }
  };
}

/**
 * Wrap a handler so only signed-in CloudNotes accounts reach it. The owner id comes from the
 * session token, never from the request. `run` receives `{ request, principal, supabase }`,
 * where `principal` is `{ userId, loginId }`.
 */
function protectedHandler(run) {
  return withErrors(async (request) => {
    const supabase = getSupabase();
    const principal = await createAccountsService(supabase).authenticate(
      request.headers.get(SESSION_HEADER),
    );
    if (!principal) return { status: 401, jsonBody: { error: "Sign in to use CloudNotes." } };
    return run({ request, principal, supabase });
  });
}

async function readJson(request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.");
  }
}

module.exports = { SESSION_HEADER, protectedHandler, readJson, withErrors };
