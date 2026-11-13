import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fetchAzurePrincipal } from "@/lib/cloudnotes";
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

    const notes = await loadNotes("azure");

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

    const saved = await createNote("azure", {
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

    await removeNote("azure", "abc/123");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/notes/abc%2F123");
    expect(init.method).toBe("DELETE");
  });

  it("surfaces the API error message and flags a signed-out session", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: "Sign in to use your notes." }, 401));

    const error = await loadNotes("azure").catch((e: unknown) => e);

    expect(error).toBeInstanceOf(NotesApiError);
    expect((error as NotesApiError).message).toBe("Sign in to use your notes.");
    expect((error as NotesApiError).isSignedOut).toBe(true);
  });

  it("reports a friendly message when the API cannot be reached", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    const error = await loadNotes("azure").catch((e: unknown) => e);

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

describe("fetchAzurePrincipal", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns the signed-in user from /.auth/me", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({
          clientPrincipal: {
            userId: "u1",
            userDetails: "ada@example.com",
            identityProvider: "aad",
          },
        }),
      ),
    );

    expect(await fetchAzurePrincipal()).toEqual({
      userId: "u1",
      userDetails: "ada@example.com",
      identityProvider: "aad",
    });
  });

  it("returns null when nobody is signed in or the endpoint is missing", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ clientPrincipal: null })));
    expect(await fetchAzurePrincipal()).toBeNull();

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("<html></html>", { status: 200 })),
    );
    expect(await fetchAzurePrincipal()).toBeNull();

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 404 })));
    expect(await fetchAzurePrincipal()).toBeNull();
  });
});
