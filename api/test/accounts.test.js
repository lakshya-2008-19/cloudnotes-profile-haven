// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  MAX_FAILURES,
  SESSION_MS,
  createAccountsService,
  hashPassword,
  normalizeLoginId,
  validatePassword,
  verifyPassword,
} = require("../src/lib/accounts");
const { createFakeSupabase } = require("./fake-supabase");

const rejects = async (promise) => promise.then(() => null, (error) => error);

describe("login ids and passwords", () => {
  it("normalises ids to lower case and accepts usernames and emails", () => {
    expect(normalizeLoginId("  Ada.Lovelace@Mail.com ")).toBe("ada.lovelace@mail.com");
    expect(normalizeLoginId("knight_42")).toBe("knight_42");
  });

  it.each(["", "ab", " ", "has space", "bad/char", "x".repeat(61), "-leading", 42, null])(
    "rejects the id %j",
    (value) => {
      expect(() => normalizeLoginId(value)).toThrow(/ID must be/);
    },
  );

  it("requires an 8 to 128 character password", () => {
    expect(validatePassword("12345678")).toBe("12345678");
    expect(() => validatePassword("short")).toThrow(/at least 8/);
    expect(() => validatePassword("x".repeat(129))).toThrow(/128/);
    expect(() => validatePassword(undefined)).toThrow(/at least 8/);
  });

  it("hashes with a random salt and verifies only the right password", async () => {
    const first = await hashPassword("correct horse");
    const second = await hashPassword("correct horse");
    expect(first).not.toBe(second);
    expect(first).not.toContain("correct horse");
    expect(await verifyPassword("correct horse", first)).toBe(true);
    expect(await verifyPassword("wrong horse", first)).toBe(false);
    expect(await verifyPassword("anything", "garbage")).toBe(false);
  });
});

describe("accounts service", () => {
  const credentials = { loginId: "Ada@Mail.com", password: "correct horse" };

  it("registers an account, stores only hashes, and signs the person in", async () => {
    const supabase = createFakeSupabase();
    const service = createAccountsService(supabase);

    const { token, account } = await service.register(credentials);

    expect(account.loginId).toBe("ada@mail.com");
    expect(await service.authenticate(token)).toEqual(account);
    const [user] = supabase.table("cn_users");
    expect(user.password_hash).not.toContain("correct horse");
    const [session] = supabase.table("cn_sessions");
    expect(session.token_hash).not.toBe(token);
    expect(JSON.stringify([...supabase.tables])).not.toContain(token);
  });

  it("does not allow two accounts with the same id", async () => {
    const service = createAccountsService(createFakeSupabase());
    await service.register(credentials);
    const error = await rejects(service.register({ ...credentials, loginId: "ADA@mail.com" }));
    expect(error).toMatchObject({ status: 409 });
  });

  it("signs in with the right password and rejects wrong ones with one message", async () => {
    const service = createAccountsService(createFakeSupabase());
    const { account } = await service.register(credentials);

    const ok = await service.login({ loginId: " ADA@mail.com", password: "correct horse" });
    expect(ok.account).toEqual(account);

    const wrongPassword = await rejects(service.login({ ...credentials, password: "wrong horse" }));
    const unknownId = await rejects(service.login({ loginId: "nobody", password: "wrong horse" }));
    expect(wrongPassword).toMatchObject({ status: 401, message: "Wrong ID or password." });
    expect(unknownId).toMatchObject({ status: 401, message: "Wrong ID or password." });
  });

  it("locks an id out after repeated failures, then lets it retry later", async () => {
    let time = 1_000_000;
    const service = createAccountsService(createFakeSupabase(), { now: () => time });
    await service.register(credentials);

    for (let i = 0; i < MAX_FAILURES; i += 1) {
      await rejects(service.login({ ...credentials, password: "wrong horse" }));
    }
    expect(await rejects(service.login(credentials))).toMatchObject({ status: 429 });

    time += 16 * 60 * 1000;
    expect((await service.login(credentials)).account.loginId).toBe("ada@mail.com");
  });

  it("expires sessions and revokes them on logout", async () => {
    let time = 1_000_000;
    const service = createAccountsService(createFakeSupabase(), { now: () => time });
    const { token } = await service.register(credentials);
    const second = (await service.login(credentials)).token;

    await service.logout(token);
    expect(await service.authenticate(token)).toBeNull();
    expect(await service.authenticate(second)).not.toBeNull();

    time += SESSION_MS + 1;
    expect(await service.authenticate(second)).toBeNull();
    expect(await service.authenticate("")).toBeNull();
    expect(await service.authenticate(undefined)).toBeNull();
  });
});
