import { describe, expect, it } from "vitest";
import { normalizeAuthEmail } from "@/lib/auth-utils";

describe("normalizeAuthEmail", () => {
  it("trims surrounding spaces and lowercases email addresses before auth", () => {
    expect(normalizeAuthEmail("  Student.Name@Example.COM  ")).toBe("student.name@example.com");
  });
});