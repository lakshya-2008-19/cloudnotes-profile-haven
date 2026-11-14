// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { describeSettings, isSupabaseConfigured, readSettings } = require("../src/lib/supabase");
const { safeDetail } = require("../src/lib/notes");

const jwt = `eyJhbGciOiJIUzI1NiJ9.${"a".repeat(60)}.${"b".repeat(40)}`;

describe("Supabase settings", () => {
  it("trims whitespace, line breaks and trailing slashes", () => {
    const env = {
      SUPABASE_URL: "  https://abc.supabase.co/\n",
      SUPABASE_SERVICE_ROLE_KEY: ` ${jwt}\r\n`,
    };
    expect(readSettings(env)).toEqual({ url: "https://abc.supabase.co", key: jwt });
    expect(isSupabaseConfigured(env)).toBe(true);
  });

  it("is not configured when a setting is blank", () => {
    expect(
      isSupabaseConfigured({
        SUPABASE_URL: "https://abc.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "  ",
      }),
    ).toBe(false);
  });

  it("reports hints for a malformed setup without exposing values", () => {
    const env = {
      SUPABASE_URL: "https://abc.supabase.co ",
      SUPABASE_SERVICE_ROLE_KEY: '"short key"',
    };
    const described = describeSettings(env);
    expect(described.hints).toEqual(
      expect.arrayContaining([
        "url_has_whitespace",
        "key_has_whitespace",
        "value_wrapped_in_quotes",
        "key_too_short",
      ]),
    );
    expect(JSON.stringify(described)).not.toContain("short key");
  });

  it("reports no hints for a well-formed setup", () => {
    const env = { SUPABASE_URL: "https://abc.supabase.co", SUPABASE_SERVICE_ROLE_KEY: jwt };
    expect(describeSettings(env).hints).toEqual([]);
  });

  it("redacts token-like strings from error details", () => {
    const detail = safeDetail(
      new TypeError(`Headers.append: "${jwt}" is an invalid header value.`),
    );
    expect(detail).toContain("TypeError");
    expect(detail).not.toContain("eyJhbGci");
    expect(detail).toContain("[redacted]");
  });
});

describe("Supabase client on Node 20", () => {
  it("starts without a global WebSocket (Static Web Apps managed API runs Node 20)", () => {
    const { getSupabase } = require("../src/lib/supabase");
    const original = globalThis.WebSocket;
    delete globalThis.WebSocket;
    try {
      const client = getSupabase({
        SUPABASE_URL: "https://abc.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: jwt,
      });
      expect(typeof client.from).toBe("function");
    } finally {
      if (original) globalThis.WebSocket = original;
    }
  });
});
