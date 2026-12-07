import { describe, expect, it } from "vitest";
import {
  isImageAttachment,
  MAX_LOCAL_ATTACHMENT_SIZE,
  maxAttachmentSize,
  validateNoteAttachmentFile,
} from "@/lib/note-attachments";

describe("note attachment validation", () => {
  it("accepts documents, slides and pictures regardless of case", () => {
    for (const name of ["lesson.pdf", "notes.doc", "study.DOCX", "deck.ppt", "Talk.PPTX", "board.png", "x.JPG", "y.jpeg", "z.gif", "w.webp"]) {
      expect(validateNoteAttachmentFile({ name, size: 100 })).toBeNull();
    }
  });

  it("rejects other file types, including SVG and programs", () => {
    for (const name of ["notes.txt", "logo.svg", "run.exe"]) {
      expect(validateNoteAttachmentFile({ name, size: 100 })).toMatch(/^Choose a PDF, Word, PowerPoint or image file/);
    }
  });

  it("tells pictures apart from documents", () => {
    expect(isImageAttachment("Board.PNG")).toBe(true);
    expect(isImageAttachment("slides.pptx")).toBe(false);
    expect(isImageAttachment("noextension")).toBe(false);
  });

  it("limits local and guest notes to 2 MB", () => {
    expect(
      validateNoteAttachmentFile({ name: "notes.pdf", size: MAX_LOCAL_ATTACHMENT_SIZE }),
    ).toBeNull();
    expect(
      validateNoteAttachmentFile({ name: "notes.pdf", size: MAX_LOCAL_ATTACHMENT_SIZE + 1 }),
    ).toBe("This file is too large. Choose a file under 2 MB.");
  });

  it("allows account notes up to 10 MB", () => {
    const max = maxAttachmentSize(true);
    expect(max).toBe(10 * 1024 * 1024);
    expect(validateNoteAttachmentFile({ name: "notes.pdf", size: max }, max)).toBeNull();
    expect(validateNoteAttachmentFile({ name: "notes.pdf", size: max + 1 }, max)).toBe(
      "This file is too large. Choose a file under 10 MB.",
    );
    expect(maxAttachmentSize(false)).toBe(MAX_LOCAL_ATTACHMENT_SIZE);
  });
});
