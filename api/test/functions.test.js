// @vitest-environment node
import { beforeAll, describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const handlers = {};
const rows = [];

/**
 * Load the real function registrations with `@azure/functions` and the Supabase client replaced
 * by in-memory fakes, so the HTTP layer (headers, status codes, error mapping) is exercised.
 */
function installFakes() {
  const fakeApp = { http: (name, options) => (handlers[name] = options) };
  require.cache[require.resolve("@azure/functions")] = {
    id: "@azure/functions",
    filename: require.resolve("@azure/functions"),
    loaded: true,
    exports: { app: fakeApp },
  };

  const query = () => {
    const state = { op: "select", payload: null, filters: [] };
    const builder = {
      select: () => builder,
      insert: (payload) => ((state.op = "insert"), (state.payload = payload), builder),
      delete: () => ((state.op = "delete"), builder),
      eq: (column, value) => (state.filters.push([column, value]), builder),
      order: () => builder,
      limit: () => builder,
      single: () => ((state.single = true), builder),
      then: (resolve, reject) => Promise.resolve(run()).then(resolve, reject),
    };
    const matches = (row) => state.filters.every(([column, value]) => row[column] === value);
    function run() {
      if (state.op === "insert") {
        const row = { updated_at: "2026-11-13T09:00:00.000Z", ...state.payload };
        rows.push(row);
        return { data: state.single ? row : [row], error: null };
      }
      if (state.op === "delete") {
        const removed = rows.filter(matches);
        removed.forEach((row) => rows.splice(rows.indexOf(row), 1));
        return { data: removed, error: null };
      }
      return { data: rows.filter(matches), error: null };
    }
    return builder;
  };
  const fakeSupabase = {
    from: query,
    storage: {
      from: () => ({
        upload: async () => ({ error: null }),
        remove: async () => ({ error: null }),
        list: async () => ({ data: [], error: null }),
        createSignedUrls: async (paths) => ({
          data: paths.map((path) => ({ path, signedUrl: `https://signed.test/${path}` })),
          error: null,
        }),
      }),
    },
  };
  const supabasePath = require.resolve("../src/lib/supabase");
  require.cache[supabasePath] = {
    id: supabasePath,
    filename: supabasePath,
    loaded: true,
    exports: { getSupabase: () => fakeSupabase, isSupabaseConfigured: () => true },
  };
}

const principalHeader = (userId, roles = ["anonymous", "authenticated"]) =>
  Buffer.from(
    JSON.stringify({
      userId,
      userDetails: `${userId}@example.com`,
      identityProvider: "aad",
      userRoles: roles,
    }),
  ).toString("base64");

function makeRequest({ method = "GET", user = "user-a", roles, body, params = {}, rawBody } = {}) {
  const headers = new Map();
  if (user) headers.set("x-ms-client-principal", principalHeader(user, roles));
  return {
    method,
    params,
    headers: { get: (name) => headers.get(name.toLowerCase()) ?? null },
    json: async () => (rawBody !== undefined ? JSON.parse(rawBody) : body),
  };
}

const context = { error: () => {} };
const call = (name, request) => handlers[name].handler(request, context);

describe("HTTP functions", () => {
  beforeAll(() => {
    installFakes();
    require("../src/functions/notes");
    require("../src/functions/profile");
  });

  it("registers the notes routes with Static Web Apps-friendly settings", () => {
    expect(handlers.notes).toMatchObject({
      route: "notes",
      methods: ["GET", "POST"],
      authLevel: "anonymous",
    });
    expect(handlers.noteById).toMatchObject({ route: "notes/{id}", methods: ["DELETE"] });
    expect(handlers.health.route).toBe("health");
  });

  it("registers the profile route and protects it", async () => {
    expect(handlers.profile).toMatchObject({ route: "profile", methods: ["GET", "PUT"] });
    expect((await call("profile", makeRequest({ user: null }))).status).toBe(401);
    expect(
      (await call("profile", makeRequest({ method: "PUT", user: null, body: {} }))).status,
    ).toBe(401);
  });

  it("answers 401 when the Static Web Apps principal is missing or anonymous", async () => {
    expect((await call("notes", makeRequest({ user: null }))).status).toBe(401);
    expect((await call("notes", makeRequest({ roles: ["anonymous"] }))).status).toBe(401);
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
      },
    });
  });
});
