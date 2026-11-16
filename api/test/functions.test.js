// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const handlers = {};
const { createFakeSupabase } = require("./fake-supabase");
const fakeSupabase = createFakeSupabase();

/**
 * Load the real function registrations with `@azure/functions` and the Supabase client replaced
 * by an in-memory fake, so the HTTP layer (headers, status codes, error mapping) is exercised.
 */
function installFakes() {
  const fakeApp = { http: (name, options) => (handlers[name] = options) };
  require.cache[require.resolve("@azure/functions")] = {
    id: "@azure/functions",
    filename: require.resolve("@azure/functions"),
    loaded: true,
    exports: { app: fakeApp },
  };
  const supabasePath = require.resolve("../src/lib/supabase");
  require.cache[supabasePath] = {
    id: supabasePath,
    filename: supabasePath,
    loaded: true,
    exports: { getSupabase: () => fakeSupabase, isSupabaseConfigured: () => true },
  };
}

const tokens = {};

function makeRequest({ method = "GET", user = "user-a", token, body, params = {}, rawBody } = {}) {
  const headers = new Map();
  const sessionToken = token ?? (user ? tokens[user] : undefined);
  if (sessionToken) headers.set("x-cn-session", sessionToken);
  return {
    method,
    params,
    headers: { get: (name) => headers.get(name.toLowerCase()) ?? null },
    json: async () => (rawBody !== undefined ? JSON.parse(rawBody) : body),
  };
}

const context = { error: () => {} };
const call = (name, request) => handlers[name].handler(request, context);

async function register(loginId) {
  const response = await call(
    "authRegister",
    makeRequest({ method: "POST", user: null, body: { loginId, password: "correct horse" } }),
  );
  tokens[loginId] = response.jsonBody.token;
  return response;
}

describe("HTTP functions", () => {
  beforeAll(() => {
    installFakes();
    require("../src/functions/auth");
    require("../src/functions/notes");
    require("../src/functions/folders");
    require("../src/functions/profile");
  });

  it("registers, signs in, identifies and signs out an account", async () => {
    const registered = await register("user-a");
    expect(registered.status).toBe(201);
    expect(registered.jsonBody.account.loginId).toBe("user-a");
    await register("user-b");

    const duplicate = await call(
      "authRegister",
      makeRequest({ method: "POST", user: null, body: { loginId: "USER-A", password: "whatever12" } }),
    );
    expect(duplicate.status).toBe(409);

    const wrong = await call(
      "authLogin",
      makeRequest({ method: "POST", user: null, body: { loginId: "user-a", password: "nope-nope" } }),
    );
    expect(wrong.status).toBe(401);

    const login = await call(
      "authLogin",
      makeRequest({
        method: "POST",
        user: null,
        body: { loginId: "user-a", password: "correct horse" },
      }),
    );
    expect(login.status).toBe(200);

    const me = await call("authMe", makeRequest({ token: login.jsonBody.token }));
    expect(me.jsonBody.account.loginId).toBe("user-a");
    expect((await call("authMe", makeRequest({ user: null }))).status).toBe(401);

    await call("authLogout", makeRequest({ method: "POST", token: login.jsonBody.token }));
    expect((await call("authMe", makeRequest({ token: login.jsonBody.token }))).status).toBe(401);
    // Other sessions of the same account are untouched.
    expect((await call("authMe", makeRequest({ user: "user-a" }))).status).toBe(200);
  });

  it("registers the notes routes with Static Web Apps-friendly settings", () => {
    expect(handlers.notes).toMatchObject({
      route: "notes",
      methods: ["GET", "POST"],
      authLevel: "anonymous",
    });
    expect(handlers.noteById).toMatchObject({
      route: "notes/{id}",
      methods: ["PATCH", "DELETE"],
    });
    expect(handlers.health.route).toBe("health");
  });

  it("registers the profile route and protects it", async () => {
    expect(handlers.profile).toMatchObject({ route: "profile", methods: ["GET", "PUT"] });
    expect((await call("profile", makeRequest({ user: null }))).status).toBe(401);
    expect(
      (await call("profile", makeRequest({ method: "PUT", user: null, body: {} }))).status,
    ).toBe(401);
  });

  it("answers 401 when the session token is missing or unknown", async () => {
    expect((await call("notes", makeRequest({ user: null }))).status).toBe(401);
    expect((await call("notes", makeRequest({ token: "x".repeat(43) }))).status).toBe(401);
  });

  it("creates, lists and deletes a note for the signed-in user", async () => {
    const created = await call(
      "notes",
      makeRequest({
        method: "POST",
        body: { title: "Cosmos vs Supabase", category: "Databases", body: "x", tags: ["db"] },
      }),
    );
    expect(created.status).toBe(201);
    const { id } = created.jsonBody.note;

    const listed = await call("notes", makeRequest());
    expect(listed.status).toBe(200);
    expect(listed.jsonBody.notes.map((note) => note.id)).toEqual([id]);

    const otherUser = await call(
      "noteById",
      makeRequest({ method: "DELETE", user: "user-b", params: { id } }),
    );
    expect(otherUser.status).toBe(404);

    const deleted = await call("noteById", makeRequest({ method: "DELETE", params: { id } }));
    expect(deleted.status).toBe(204);
  });

  it("stars, trashes, restores and lists folders over HTTP", async () => {
    await register("user-c");
    const created = await call(
      "notes",
      makeRequest({
        method: "POST",
        user: "user-c",
        body: { title: "Quantum", category: "Physics", body: "x" },
      }),
    );
    const { id } = created.jsonBody.note;

    const starred = await call(
      "noteById",
      makeRequest({ method: "PATCH", user: "user-c", params: { id }, body: { favorite: true } }),
    );
    expect(starred.jsonBody.note.favorite).toBe(true);
    const trashed = await call(
      "noteById",
      makeRequest({ method: "PATCH", user: "user-c", params: { id }, body: { trashed: true } }),
    );
    expect(trashed.jsonBody.note.deletedAt).toEqual(expect.any(Number));

    const folder = await call(
      "folders",
      makeRequest({ method: "POST", user: "user-c", body: { name: "Physics" } }),
    );
    expect(folder.status).toBe(201);
    expect((await call("folders", makeRequest({ user: "user-c" }))).jsonBody.folders).toEqual([
      "Physics",
    ]);
    const deleted = await call(
      "folderByName",
      makeRequest({ method: "DELETE", user: "user-c", params: { name: "Physics" } }),
    );
    expect(deleted.status).toBe(200);
    expect(deleted.jsonBody).toEqual({ moved: 1 }); // the trashed "Quantum" note is kept
    expect((await call("folders", makeRequest({ user: "user-c" }))).jsonBody.folders).toEqual([]);
    const kept = (await call("notes", makeRequest({ user: "user-c" }))).jsonBody.notes;
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatchObject({ title: "Quantum", category: "General Study" });
    expect((await call("folders", makeRequest({ user: null }))).status).toBe(401);
  });

  it("returns 400 for invalid JSON and for invalid notes", async () => {
    const badJson = await call("notes", makeRequest({ method: "POST", rawBody: "{nope" }));
    expect(badJson.status).toBe(400);

    const badNote = await call(
      "notes",
      makeRequest({ method: "POST", body: { title: "", category: "Databases" } }),
    );
    expect(badNote.status).toBe(400);
    expect(badNote.jsonBody.error).toMatch(/title/i);
  });

  it("reports health without exposing secrets", async () => {
    const response = await handlers.health.handler();
    expect(response).toEqual({
      status: 200,
      jsonBody: {
        ok: true,
        supabaseConfigured: true,
        database: "ok",
        storage: "ok",
        profiles: "ok",
        accounts: "ok",
        folders: "ok",
      },
    });
  });
});
