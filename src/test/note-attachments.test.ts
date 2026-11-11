import { describe, expect, it } from "vitest";
import {
  MAX_NOTE_ATTACHMENT_SIZE,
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

  it("accepts an attachment up to 2 MiB and rejects a larger one", () => {
    expect(
      validateNoteAttachmentFile({ name: "notes.pdf", size: MAX_NOTE_ATTACHMENT_SIZE }),
    ).toBeNull();
    expect(
      validateNoteAttachmentFile({ name: "notes.pdf", size: MAX_NOTE_ATTACHMENT_SIZE + 1 }),
    ).toBe("This file is too large. Choose a document under 2 MB.");
  });
});