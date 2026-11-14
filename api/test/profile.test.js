// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { createProfilesService, parseProfile } = require("../src/lib/profiles");

/** In-memory stand-in for the supabase-js calls the profile service makes. */
function createFakeSupabase() {
  const rows = new Map();
  return {
    rows,
    from: () => {
      const state = { op: "select", payload: null, owner: null };
      const builder = {
        select: () => builder,
        eq: (_column, value) => ((state.owner = value), builder),
        upsert: (payload) => ((state.op = "upsert"), (state.payload = payload), builder),
        maybeSingle: () => Promise.resolve(run(false)),
        single: () => Promise.resolve(run(true)),
      };
      function run() {
        if (state.op === "upsert") {
          const row = { ...state.payload };
          rows.set(row.owner_id, row);
          return { data: row, error: null };
        }
        return { data: rows.get(state.owner) ?? null, error: null };
      }
      return builder;
    },
  };
}

const png = "data:image/png;base64,iVBORw0KGgo=";

describe("profiles service", () => {
  it("returns null before a profile is saved, then the saved profile", async () => {
    const service = createProfilesService(createFakeSupabase());
    expect(await service.get("user-a")).toBeNull();

    const saved = await service.save("user-a", { name: "  Ada  ", preset: "wizard", avatar: png });

    expect(saved).toEqual({ name: "Ada", preset: "wizard", avatar: png });
    expect(await service.get("user-a")).toEqual(saved);
  });

  it("keeps each user's profile separate and ignores an owner id in the body", async () => {
    const supabase = createFakeSupabase();
    const service = createProfilesService(supabase);

    await service.save("user-a", { name: "A", preset: "knight", avatar: "", owner_id: "attacker" });
    await service.save("user-b", { name: "B", preset: "scribe", avatar: "" });

    expect((await service.get("user-a")).name).toBe("A");
    expect((await service.get("user-b")).name).toBe("B");
    expect([...supabase.rows.keys()].sort()).toEqual(["user-a", "user-b"]);
  });

  it.each([
    ["an empty name", { name: "  ", preset: "knight" }, 400],
    ["a name over 40 characters", { name: "x".repeat(41), preset: "knight" }, 400],
    ["an unknown preset", { name: "A", preset: "dragon" }, 400],
    [
      "a non-image avatar",
      { name: "A", preset: "knight", avatar: "https://example.com/a.png" },
      400,
    ],
    [
      "an svg avatar",
      { name: "A", preset: "knight", avatar: "data:image/svg+xml;base64,AAAA" },
      400,
    ],
    [
      "an oversized avatar",
      { name: "A", preset: "knight", avatar: `data:image/png;base64,${"A".repeat(400000)}` },
      413,
    ],
    ["a non-object body", "nope", 400],
  ])("rejects %s", (_label, input, status) => {
    expect(() => parseProfile(input)).toThrow(expect.objectContaining({ status }));
  });

  it("treats a missing avatar as 'use the preset'", () => {
    expect(parseProfile({ name: "A", preset: "scholar" })).toEqual({
      name: "A",
      preset: "scholar",
      avatar: "",
    });
  });
});
