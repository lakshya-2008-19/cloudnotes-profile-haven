// In-memory stand-in for the supabase-js calls the CloudNotes API makes (tables + storage).
const crypto = require("node:crypto");

function createFakeSupabase() {
  const tables = new Map();
  const table = (name) => {
    if (!tables.has(name)) tables.set(name, []);
    return tables.get(name);
  };

  function from(name) {
    const state = { op: "select", payload: null, filters: [] };
    const matches = (row) => state.filters.every(([column, value]) => row[column] === value);
    const builder = {
      select: () => builder,
      insert: (payload) => ((state.op = "insert"), (state.payload = payload), builder),
      update: (payload) => ((state.op = "update"), (state.payload = payload), builder),
      delete: () => ((state.op = "delete"), builder),
      eq: (column, value) => (state.filters.push([column, value]), builder),
      order: () => builder,
      limit: () => builder,
      single: () => ((state.single = true), builder),
      maybeSingle: () => ((state.maybe = true), builder),
      then: (resolve, reject) => Promise.resolve(run()).then(resolve, reject),
    };
    function run() {
      const rows = table(name);
      if (state.op === "insert") {
        const row = { updated_at: "2026-11-13T09:00:00.000Z", ...state.payload };
        if (name === "cn_users") {
          if (rows.some((existing) => existing.login_id === row.login_id)) {
            return { data: null, error: { code: "23505", message: "duplicate key value" } };
          }
          row.id = crypto.randomUUID();
        }
        if (
          name === "cn_folders" &&
          rows.some((r) => r.owner_id === row.owner_id && r.name === row.name)
        ) {
          return { data: null, error: { code: "23505", message: "duplicate key value" } };
        }
        rows.push(row);
        return { data: state.single ? row : [row], error: null };
      }
      if (state.op === "update") {
        const changed = rows.filter(matches);
        changed.forEach((row) => Object.assign(row, state.payload));
        return { data: changed, error: null };
      }
      if (state.op === "delete") {
        const removed = rows.filter(matches);
        removed.forEach((row) => rows.splice(rows.indexOf(row), 1));
        return { data: removed, error: null };
      }
      const found = rows.filter(matches);
      if (state.maybe) return { data: found[0] ?? null, error: null };
      return { data: found, error: null };
    }
    return builder;
  }

  return {
    from,
    tables,
    table,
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
}

module.exports = { createFakeSupabase };
