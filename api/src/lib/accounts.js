"use strict";

/**
 * CloudNotes accounts (pure logic, no Azure Functions imports).
 *
 * A person registers with a unique ID (a username or an email) and a password. Passwords are
 * stored only as salted scrypt hashes. Signing in returns a random session token; Supabase
 * keeps just its SHA-256, so a leaked table cannot be used to sign in. Every other API route
 * derives the owner id from that token, never from the request body.
 */

const crypto = require("node:crypto");
const { HttpError } = require("./notes");

const USERS_TABLE = "cn_users";
const SESSIONS_TABLE = "cn_sessions";
const SESSION_DAYS = 30;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;

const MIN_PASSWORD = 8;
const MAX_PASSWORD = 128;
const LOGIN_ID_RE = /^[a-z0-9][a-z0-9._@+-]{2,59}$/;

const SCRYPT_KEYLEN = 64;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 };

/** Failed sign-ins tolerated per ID within the window (per server instance, best effort). */
const MAX_FAILURES = 8;
const FAILURE_WINDOW_MS = 15 * 60 * 1000;

/* ---------- validation ---------- */

/** IDs are case-insensitive: "Ada@Mail.com" and "ada@mail.com" are the same account. */
function normalizeLoginId(value) {
  const id = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!LOGIN_ID_RE.test(id)) {
    throw new HttpError(
      400,
      "Your ID must be 3 to 60 characters: letters, numbers and . _ - @ + only.",
    );
  }
  return id;
}

function validatePassword(value) {
  if (typeof value !== "string" || value.length < MIN_PASSWORD) {
    throw new HttpError(400, `Your password must be at least ${MIN_PASSWORD} characters.`);
  }
  if (value.length > MAX_PASSWORD) {
    throw new HttpError(400, `Your password must be ${MAX_PASSWORD} characters or fewer.`);
  }
  return value;
}

/* ---------- passwords and tokens ---------- */

function scrypt(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

async function verifyPassword(password, stored) {
  const [scheme, saltHex, keyHex] = String(stored ?? "").split("$");
  if (scheme !== "scrypt" || !saltHex || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"));
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

function newToken() {
  return crypto.randomBytes(32).toString("base64url");
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/* ---------- service ---------- */

function createAccountsService(supabase, { now = () => Date.now() } = {}) {
  const failures = new Map();
  // Used so an unknown ID costs the same time as a wrong password.
  const decoyHash = hashPassword("decoy-password");

  function checkThrottle(loginId) {
    const entry = failures.get(loginId);
    if (!entry) return;
    if (now() - entry.since > FAILURE_WINDOW_MS) {
      failures.delete(loginId);
      return;
    }
    if (entry.count >= MAX_FAILURES) {
      throw new HttpError(429, "Too many attempts. Wait a few minutes and try again.");
    }
  }

  function recordFailure(loginId) {
    const entry = failures.get(loginId);
    if (!entry || now() - entry.since > FAILURE_WINDOW_MS) {
      failures.set(loginId, { count: 1, since: now() });
    } else {
      entry.count += 1;
    }
  }

  async function openSession(userId) {
    const token = newToken();
    const expiresAt = new Date(now() + SESSION_MS).toISOString();
    const { error } = await supabase
      .from(SESSIONS_TABLE)
      .insert({ token_hash: hashToken(token), user_id: userId, expires_at: expiresAt });
    if (error) throw error;
    return token;
  }

  return {
    async register(input) {
      const loginId = normalizeLoginId(input?.loginId);
      const password = validatePassword(input?.password);
      const passwordHash = await hashPassword(password);
      const { data, error } = await supabase
        .from(USERS_TABLE)
        .insert({ login_id: loginId, password_hash: passwordHash })
        .select("id, login_id")
        .single();
      if (error) {
        if (error.code === "23505") {
          throw new HttpError(409, "That ID is already taken. Choose another or sign in.");
        }
        throw error;
      }
      const token = await openSession(data.id);
      return { token, account: { userId: data.id, loginId: data.login_id } };
    },

    async login(input) {
      const loginId = typeof input?.loginId === "string" ? input.loginId.trim().toLowerCase() : "";
      const password = typeof input?.password === "string" ? input.password : "";
      if (!loginId || !password || password.length > MAX_PASSWORD) {
        throw new HttpError(401, "Wrong ID or password.");
      }
      checkThrottle(loginId);

      const { data: user, error } = await supabase
        .from(USERS_TABLE)
        .select("id, login_id, password_hash")
        .eq("login_id", loginId)
        .maybeSingle();
      if (error) throw error;

      const valid = await verifyPassword(password, user ? user.password_hash : await decoyHash);
      if (!user || !valid) {
        recordFailure(loginId);
        throw new HttpError(401, "Wrong ID or password.");
      }
      failures.delete(loginId);
      const token = await openSession(user.id);
      return { token, account: { userId: user.id, loginId: user.login_id } };
    },

    /** Returns `{ userId, loginId }` for a valid, unexpired token, otherwise null. */
    async authenticate(token) {
      if (typeof token !== "string" || token.length < 20 || token.length > 200) return null;
      const { data: session, error } = await supabase
        .from(SESSIONS_TABLE)
        .select("user_id, expires_at")
        .eq("token_hash", hashToken(token))
        .maybeSingle();
      if (error) throw error;
      if (!session || Date.parse(session.expires_at) <= now()) return null;

      const { data: user, error: userError } = await supabase
        .from(USERS_TABLE)
        .select("id, login_id")
        .eq("id", session.user_id)
        .maybeSingle();
      if (userError) throw userError;
      return user ? { userId: user.id, loginId: user.login_id } : null;
    },

    async logout(token) {
      if (typeof token !== "string" || !token) return;
      const { error } = await supabase
        .from(SESSIONS_TABLE)
        .delete()
        .eq("token_hash", hashToken(token));
      if (error) throw error;
    },
  };
}

module.exports = {
  MAX_FAILURES,
  SESSION_MS,
  createAccountsService,
  hashPassword,
  normalizeLoginId,
  validatePassword,
  verifyPassword,
};
