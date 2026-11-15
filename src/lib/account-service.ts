import { startAccountSession, type Account } from "@/lib/cloudnotes";
import { request } from "@/lib/notes-service";

/**
 * Register / sign in with a unique ID (username or email) and a password. The API answers
 * with a session token that is kept on this device and sent with every later request.
 */

interface SessionResponse {
  token: string;
  account: Account;
}

async function submit(path: string, loginId: string, password: string): Promise<Account> {
  const payload = await request<SessionResponse>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ loginId, password }),
  });
  if (!payload?.token || !payload.account) throw new Error("CloudNotes returned an empty response.");
  startAccountSession(payload.token, payload.account);
  return payload.account;
}

export const registerAccount = (loginId: string, password: string) =>
  submit("/api/auth/register", loginId, password);

export const loginAccount = (loginId: string, password: string) =>
  submit("/api/auth/login", loginId, password);
