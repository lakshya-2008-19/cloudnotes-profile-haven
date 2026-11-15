"use strict";

const { app } = require("@azure/functions");
const { SESSION_HEADER, readJson, withErrors } = require("../lib/http");
const { createAccountsService } = require("../lib/accounts");
const { getSupabase } = require("../lib/supabase");

// Accounts: a unique ID (username or email) + password, stored in Supabase.
// These routes are public by design; everything else requires the session token they return.

app.http("authRegister", {
  methods: ["POST"],
  authLevel: "anonymous",
  route: "auth/register",
  handler: withErrors(async (request) => {
    const result = await createAccountsService(getSupabase()).register(await readJson(request));
    return { status: 201, jsonBody: result };
  }),
});

app.http("authLogin", {
  methods: ["POST"],
  authLevel: "anonymous",
  route: "auth/login",
  handler: withErrors(async (request) => {
    const result = await createAccountsService(getSupabase()).login(await readJson(request));
    return { status: 200, jsonBody: result };
  }),
});

app.http("authMe", {
  methods: ["GET"],
  authLevel: "anonymous",
  route: "auth/me",
  handler: withErrors(async (request) => {
    const account = await createAccountsService(getSupabase()).authenticate(
      request.headers.get(SESSION_HEADER),
    );
    if (!account) return { status: 401, jsonBody: { error: "Sign in to use CloudNotes." } };
    return { status: 200, jsonBody: { account } };
  }),
});

app.http("authLogout", {
  methods: ["POST"],
  authLevel: "anonymous",
  route: "auth/logout",
  handler: withErrors(async (request) => {
    await createAccountsService(getSupabase()).logout(request.headers.get(SESSION_HEADER));
    return { status: 204 };
  }),
});
