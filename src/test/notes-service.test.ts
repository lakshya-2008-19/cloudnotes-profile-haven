import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loginAccount, registerAccount } from "@/lib/account-service";
import { fetchAccount, getAuth, getProfile } from "@/lib/cloudnotes";
import { createNote, loadNotes, NotesApiError, removeNote } from "@/lib/notes-service";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("notes service", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads Azure notes from the API and maps signed attachment links", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        notes: [
          {
            id: "1",
            title: "SWA",
            category: "Azure Services",
            body: "hello",
            tags: ["Azure"],
            updatedAt: 1700000000000,
            attachment: { name: "a.pdf", size: 10, url: "https://signed.test/a.pdf" },
          },
        ],
      }),
    );

    const notes = await loadNotes("account");

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/notes",
      expect.objectContaining({ credentials: "same-origin" }),
    );
    expect(notes[0]?.attachment).toEqual({
      name: "a.pdf",
      size: 10,
      dataUrl: "https://signed.test/a.pdf",
    });
  });

  it("posts a new Azure note as JSON and returns the saved note", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        { note: { id: "9", title: "T", category: "Databases", body: "", tags: [], updatedAt: 1 } },
        201,
      ),
    );

    const saved = await createNote("account", {
      title: "T",
      category: "Databases",
      body: "",
      tags: [],
    });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/notes");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toMatchObject({ title: "T", category: "Databases" });
    expect(saved.id).toBe("9");
  });

  it("deletes an Azure note by id", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await removeNote("account", "abc/123");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/notes/abc%2F123");
    expect(init.method).toBe("DELETE");
  });

  it("surfaces the API error message and flags a signed-out session", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: "Sign in to use your notes." }, 401));

    const error = await loadNotes("account").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(NotesApiError);
    expect((error as NotesApiError).message).toBe("Sign in to use your notes.");
    expect((error as NotesApiError).isSignedOut).toBe(true);
  });

  it("reports a friendly message when the API cannot be reached", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    const error = await loadNotes("account").catch((e: unknown) => e);

    expect((error as NotesApiError).status).toBe(0);
    expect((error as NotesApiError).message).toMatch(/could not reach/i);
  });

  it("keeps local and guest notes in localStorage without calling the API", async () => {
    const saved = await createNote("local", {
      title: "Local only",
      category: "General Study",
      body: "",
      tags: [],
    });

    expect((await loadNotes("guest")).some((note) => note.id === saved.id)).toBe(true);
    await removeNote("guest", saved.id);
    expect((await loadNotes("local")).some((note) => note.id === saved.id)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("fetchAccount", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("returns null without calling the API when there is no session token", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await fetchAccount()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns the signed-in account and sends the session token", async () => {
    localStorage.setItem("cnSession", "tok-123");
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ account: { userId: "u1", loginId: "ada@example.com" } }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await fetchAccount()).toEqual({ userId: "u1", loginId: "ada@example.com" });
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect((init.headers as Record<string, string>)["X-CN-Session"]).toBe("tok-123");
  });

  it("returns null when the session is rejected or the endpoint is missing", async () => {
    localStorage.setItem("cnSession", "tok-123");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));
    expect(await fetchAccount()).toBeNull();

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("<html></html>", { status: 200 })),
    );
    expect(await fetchAccount()).toBeNull();

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 404 })));
    expect(await fetchAccount()).toBeNull();
  });
});

describe("account requests", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("registers, keeps the token and starts an account session", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ token: "tok-9", account: { userId: "u9", loginId: "sir_lancelot" } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const account = await registerAccount("sir_lancelot", "correct horse");

    expect(account).toEqual({ userId: "u9", loginId: "sir_lancelot" });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/auth/register");
    expect(JSON.parse((fetchMock.mock.calls[0]?.[1] as RequestInit).body as string)).toEqual({
      loginId: "sir_lancelot",
      password: "correct horse",
    });
    expect(localStorage.getItem("cnSession")).toBe("tok-9");
    expect(getAuth()).toMatchObject({ mode: "account", userId: "u9" });
    expect(getProfile().name).toBe("sir_lancelot");
  });

  it("surfaces the server's message and stores nothing when sign-in fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "Wrong ID or password." }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    await expect(loginAccount("ada", "wrong-pass")).rejects.toThrow("Wrong ID or password.");
    expect(localStorage.getItem("cnSession")).toBeNull();
    expect(getAuth()).toBeNull();
  });
});
