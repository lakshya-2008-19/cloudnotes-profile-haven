// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  classifySupabaseError,
  createNotesService,
  parsePrincipal,
  HttpError,
} = require("../src/lib/notes");

/** Minimal in-memory stand-in for the parts of supabase-js the notes service uses. */
function createFakeSupabase({ failInsert = false } = {}) {
  let tick = 0;
  const rows = [];
  const files = new Map();

  function table() {
    const state = {
      op: "select",
      payload: null,
      filters: [],
      order: null,
      limit: null,
      single: false,
    };
    const builder = {
      select: () => builder,
      insert: (payload) => ((state.op = "insert"), (state.payload = payload), builder),
      delete: () => ((state.op = "delete"), builder),
      eq: (column, value) => (state.filters.push([column, value]), builder),
      order: (column, { ascending }) => ((state.order = [column, ascending]), builder),
      limit: (count) => ((state.limit = count), builder),
      single: () => ((state.single = true), builder),
      then: (resolve, reject) => Promise.resolve(run()).then(resolve, reject),
    };

    function matches(row) {
      return state.filters.every(([column, value]) => row[column] === value);
    }

    function run() {
      if (state.op === "insert") {
        if (failInsert) return { data: null, error: new Error("insert failed") };
        const stamp = new Date(Date.UTC(2026, 10, 13, 9, 0, ++tick)).toISOString();
        const row = { created_at: stamp, updated_at: stamp, ...state.payload };
        rows.push(row);
        return { data: state.single ? row : [row], error: null };
      }
      if (state.op === "delete") {
        const removed = rows.filter(matches);
        for (const row of removed) rows.splice(rows.indexOf(row), 1);
        return { data: removed, error: null };
      }
      let result = rows.filter(matches);
      if (state.order) {
        const [column, ascending] = state.order;
        result = [...result].sort(
          (a, b) => (a[column] < b[column] ? -1 : 1) * (ascending ? 1 : -1),
        );
      }
      if (state.limit !== null) result = result.slice(0, state.limit);
      return { data: result, error: null };
    }
    return builder;
  }

  return {
    rows,
    files,
    from: () => table(),
    storage: {
      from: () => ({
        upload: async (path, bytes) => (files.set(path, bytes), { error: null }),
        remove: async (paths) => (paths.forEach((path) => files.delete(path)), { error: null }),
        createSignedUrls: async (paths) => ({
          data: paths.map((path) => ({
            path,
            signedUrl: `https://signed.test/${path}`,
            error: null,
          })),
          error: null,
        }),
      }),
    },
  };
}

const dataUrl = (bytes, type = "application/pdf") =>
  `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
const pdfBytes = () => Buffer.from("%PDF-1.4 fake document");
const note = (overrides = {}) => ({
  title: "Big-O",
  category: "Algorithms",
  body: "O(n log n)",
  tags: ["cs"],
  ...overrides,
});

describe("parsePrincipal", () => {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64");

  it("reads a signed-in Static Web Apps principal", () => {
    const header = encode({
      userId: "abc123",
      userDetails: "ada@example.com",
      identityProvider: "aad",
      userRoles: ["anonymous", "authenticated"],
    });
    expect(parsePrincipal(header)).toEqual({
      userId: "abc123",
      name: "ada@example.com",
      provider: "aad",
    });
  });

  it("rejects missing, malformed and anonymous principals", () => {
    expect(parsePrincipal(undefined)).toBeNull();
    expect(parsePrincipal("not-base64-json")).toBeNull();
    expect(parsePrincipal(encode({ userId: "abc", userRoles: ["anonymous"] }))).toBeNull();
    expect(parsePrincipal(encode({ userRoles: ["authenticated"] }))).toBeNull();
  });
});

describe("notes service", () => {
  it("lists only the caller's notes, newest first", async () => {
    const service = createNotesService(createFakeSupabase());
    await service.create("user-a", note({ title: "First" }));
    await service.create("user-b", note({ title: "Someone else's" }));
    await service.create("user-a", note({ title: "Second" }));

    const titles = (await service.list("user-a")).map((n) => n.title);

    expect(titles).toEqual(["Second", "First"]);
  });

  it("stores the signed-in user as owner and normalizes fields", async () => {
    const supabase = createFakeSupabase();
    const service = createNotesService(supabase);

    const saved = await service.create(
      "user-a",
      note({ title: "  Padded  ", tags: ["#azure", " ", "swa"], owner_id: "attacker" }),
    );

    expect(saved.title).toBe("Padded");
    expect(saved.tags).toEqual(["azure", "swa"]);
    expect(supabase.rows[0].owner_id).toBe("user-a");
  });

  it.each([
    ["an empty title", note({ title: "   " })],
    ["an unknown category", note({ category: "Secrets" })],
    ["tags that are not text", note({ tags: [1] })],
    ["a non-object body", "nope"],
  ])("rejects %s", async (_label, input) => {
    const service = createNotesService(createFakeSupabase());
    await expect(service.create("user-a", input)).rejects.toMatchObject({ status: 400 });
  });

  it("uploads an attachment under the owner's folder and returns a signed link", async () => {
    const supabase = createFakeSupabase();
    const service = createNotesService(supabase);

    const saved = await service.create(
      "user-a",
      note({ attachment: { name: "../../notes.pdf", size: 22, dataUrl: dataUrl(pdfBytes()) } }),
    );

    const [path] = [...supabase.files.keys()];
    expect(path).toBe(`user-a/${saved.id}/notes.pdf`);
    expect(saved.attachment).toEqual({
      name: "notes.pdf",
      size: pdfBytes().length,
      url: `https://signed.test/${path}`,
    });
  });

  it("rejects attachments with the wrong type, size or contents", async () => {
    const service = createNotesService(createFakeSupabase());
    const tooBig = Buffer.concat([Buffer.from("%PDF"), Buffer.alloc(2 * 1024 * 1024)]);

    const attempts = [
      [{ name: "run.exe", size: 1, dataUrl: dataUrl(pdfBytes()) }, 400],
      [{ name: "fake.pdf", size: 1, dataUrl: dataUrl(Buffer.from("just text")) }, 400],
      [{ name: "huge.pdf", size: tooBig.length, dataUrl: dataUrl(tooBig) }, 413],
      [{ name: "bad.pdf", size: 1, dataUrl: "https://example.com/file.pdf" }, 400],
    ];
    for (const [attachment, status] of attempts) {
      await expect(service.create("user-a", note({ attachment }))).rejects.toMatchObject({
        status,
      });
    }
  });

  it("removes the uploaded file when the database insert fails", async () => {
    const supabase = createFakeSupabase({ failInsert: true });
    const service = createNotesService(supabase);

    await expect(
      service.create(
        "user-a",
        note({ attachment: { name: "a.pdf", size: 1, dataUrl: dataUrl(pdfBytes()) } }),
      ),
    ).rejects.toThrow("insert failed");

    expect(supabase.files.size).toBe(0);
  });

  it("deletes a note and its attachment, but only for the owner", async () => {
    const supabase = createFakeSupabase();
    const service = createNotesService(supabase);
    const saved = await service.create(
      "user-a",
      note({ attachment: { name: "a.pdf", size: 1, dataUrl: dataUrl(pdfBytes()) } }),
    );

    await expect(service.remove("user-b", saved.id)).rejects.toMatchObject({ status: 404 });
    expect(supabase.rows).toHaveLength(1);

    await service.remove("user-a", saved.id);
    expect(supabase.rows).toHaveLength(0);
    expect(supabase.files.size).toBe(0);
  });

  it("treats an id that is not a UUID as not found", async () => {
    const service = createNotesService(createFakeSupabase());
    const error = await service.remove("user-a", "1; drop table").catch((e) => e);
    expect(error).toBeInstanceOf(HttpError);
    expect(error.status).toBe(404);
  });
});

describe("classifySupabaseError", () => {
  it.each([
    [{ message: "Invalid API key" }, "bad_key"],
    [{ message: "JWT expired" }, "bad_key"],
    [{ code: "42P01", message: 'relation "public.cn_notes" does not exist' }, "table_missing"],
    [
      {
        code: "PGRST205",
        message: "Could not find the table 'public.cn_notes' in the schema cache",
      },
      "table_missing",
    ],
    [{ message: "TypeError: fetch failed" }, "unreachable"],
    [{ message: "something else" }, "error"],
  ])("maps %j to %s", (error, expected) => {
    expect(classifySupabaseError(error)).toBe(expected);
  });
});
