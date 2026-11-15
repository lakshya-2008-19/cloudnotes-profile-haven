import { beforeEach, describe, expect, it } from "vitest";

import {
  applyAccountSession,
  applyGuestProfile,
  getProfile,
  saveProfile,
  setAuth,
} from "@/lib/cloudnotes";

describe("profiles are kept separate per sign-in mode", () => {
  beforeEach(() => localStorage.clear());

  it("does not share a changed photo between local and account sessions", () => {
    setAuth("local");
    saveProfile({ name: "Local Knight", avatar: "data:image/png;base64,AAAA", preset: "knight" });

    applyAccountSession({ userId: "u1", loginId: "ada@example.com" });
    expect(getProfile()).toMatchObject({ name: "ada@example.com", avatar: "" });

    saveProfile({ name: "Ada", avatar: "data:image/png;base64,BBBB", preset: "scribe" });

    setAuth("local");
    expect(getProfile()).toMatchObject({
      name: "Local Knight",
      avatar: "data:image/png;base64,AAAA",
    });
  });

  it("keeps two accounts on one browser apart", () => {
    applyAccountSession({ userId: "u1", loginId: "one@example.com" });
    saveProfile({ name: "One", avatar: "", preset: "knight" });

    applyAccountSession({ userId: "u2", loginId: "two@example.com" });
    expect(getProfile().name).toBe("two@example.com");

    applyAccountSession({ userId: "u1", loginId: "one@example.com" });
    expect(getProfile().name).toBe("One");
  });

  it("gives guests their own profile and does not overwrite it on the next visit", () => {
    setAuth("local");
    saveProfile({ name: "Local Knight", avatar: "", preset: "knight" });

    setAuth("guest");
    applyGuestProfile();
    saveProfile({ name: "Guest Wanderer", avatar: "data:image/png;base64,CCCC", preset: "scribe" });
    applyGuestProfile();

    expect(getProfile().avatar).toBe("data:image/png;base64,CCCC");
    setAuth("local");
    expect(getProfile().name).toBe("Local Knight");
  });
});
