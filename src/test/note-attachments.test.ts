import { describe, expect, it } from "vitest";
import {
  MAX_LOCAL_ATTACHMENT_SIZE,
  maxAttachmentSize,
  validateNoteAttachmentFile,
} from "@/lib/note-attachments";

describe("note attachment validation", () => {
  it("accepts PDF and Word document extensions regardless of case", () => {
    for (const name of ["lesson.pdf", "notes.doc", "study.DOCX"]) {
      expect(validateNoteAttachmentFile({ name, size: 100 })).toBeNull();
    }
  });

  it("rejects file types other than PDF and Word documents", () => {
    expect(validateNoteAttachmentFile({ name: "notes.txt", size: 100 })).toBe(
      "Choose a PDF or Word document (.doc or .docx).",
    );
  });

  it("limits local and guest notes to 2 MB", () => {
    expect(
      validateNoteAttachmentFile({ name: "notes.pdf", size: MAX_LOCAL_ATTACHMENT_SIZE }),
    ).toBeNull();
    expect(
      validateNoteAttachmentFile({ name: "notes.pdf", size: MAX_LOCAL_ATTACHMENT_SIZE + 1 }),
    ).toBe("This file is too large. Choose a document under 2 MB.");
  });

  it("allows account notes up to 10 MB", () => {
    const max = maxAttachmentSize(true);
    expect(max).toBe(10 * 1024 * 1024);
    expect(validateNoteAttachmentFile({ name: "notes.pdf", size: max }, max)).toBeNull();
    expect(validateNoteAttachmentFile({ name: "notes.pdf", size: max + 1 }, max)).toBe(
      "This file is too large. Choose a document under 10 MB.",
    );
    expect(maxAttachmentSize(false)).toBe(MAX_LOCAL_ATTACHMENT_SIZE);
  });
});
