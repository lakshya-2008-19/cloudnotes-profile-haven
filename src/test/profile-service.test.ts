import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { applyAzureSession, getProfile, saveProfile, setAuth } from "@/lib/cloudnotes";
import { NotesApiError } from "@/lib/notes-service";
import { saveProfileEverywhere, syncProfileOnLoad } from "@/lib/profile-service";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const principal = { userId: "u1", userDetails: "ada@example.com", identityProvider: "aad" };

describe("profile sync", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("a new device picks up the name and photo saved from another device", async () => {
    applyAzureSession(principal); // fresh browser: only the email-based default exists
    fetchMock.mockResolvedValue(
      jsonResponse({
        profile: { name: "Ada", preset: "wizard", avatar: "data:image/png;base64,AAAA" },
      }),
    );

    const synced = await syncProfileOnLoad("azure");

    expect(synced).toEqual({ name: "Ada", preset: "wizard", avatar: "data:image/png;base64,AAAA" });
    expect(getProfile()).toEqual(synced); // also cached in this browser
  });

  it("uploads this browser's profile when the account has none yet", async () => {
    applyAzureSession(principal);
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ profile: null }))
      .mockImplementationOnce(async (_url: string, init: RequestInit) =>
        jsonResponse({ profile: JSON.parse(init.body as string) }),
      );

    const synced = await syncProfileOnLoad("azure");

    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(url).toBe("/api/profile");
    expect(init.method).toBe("PUT");
    expect(synced.name).toBe("ada@example.com");
  });

  it("never calls the API for local and guest sessions", async () => {
    setAuth("local");
    saveProfile({ name: "Knight", avatar: "", preset: "knight" });

    expect((await syncProfileOnLoad("local")).name).toBe("Knight");
    setAuth("guest");
    expect((await syncProfileOnLoad("guest")).name).toBe("Guest Wanderer");
    setAuth("local");
    await saveProfileEverywhere("local", { name: "Renamed", avatar: "", preset: "scribe" });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(getProfile().name).toBe("Renamed");
  });

  it("saves an Azure profile to the account and then to this browser", async () => {
    applyAzureSession(principal);
    fetchMock.mockImplementation(async (_url: string, init: RequestInit) =>
      jsonResponse({ profile: JSON.parse(init.body as string) }),
    );

    await saveProfileEverywhere("azure", { name: "Ada L.", avatar: "", preset: "scholar" });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/profile",
      expect.objectContaining({ method: "PUT" }),
    );
    expect(getProfile()).toEqual({ name: "Ada L.", avatar: "", preset: "scholar" });
  });

  it("keeps the old profile and reports the error when the cloud save fails", async () => {
    applyAzureSession(principal);
    saveProfile({ name: "Before", avatar: "", preset: "knight" });
    fetchMock.mockResolvedValue(jsonResponse({ error: "That photo is too large." }, 413));

    const error = await saveProfileEverywhere("azure", {
      name: "After",
      avatar: "",
      preset: "knight",
    }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(NotesApiError);
    expect((error as NotesApiError).message).toBe("That photo is too large.");
    expect(getProfile().name).toBe("Before");
  });
});
