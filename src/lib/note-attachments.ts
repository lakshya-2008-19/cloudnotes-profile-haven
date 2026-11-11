export const MAX_NOTE_ATTACHMENT_SIZE = 2 * 1024 * 1024;
export const NOTE_ATTACHMENT_EXTENSIONS = [".pdf", ".doc", ".docx"] as const;

export interface NoteAttachment {
  name: string;
  size: number;
  dataUrl: string;
}

export function validateNoteAttachmentFile(file: Pick<File, "name" | "size">): string | null {
  const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
  if (!NOTE_ATTACHMENT_EXTENSIONS.some((allowed) => allowed === extension)) {
    return "Choose a PDF or Word document (.doc or .docx).";
  }
  if (file.size > MAX_NOTE_ATTACHMENT_SIZE) {
    return "This file is too large. Choose a document under 2 MB.";
  }
  return null;
}