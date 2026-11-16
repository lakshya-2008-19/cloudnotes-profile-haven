const MB = 1024 * 1024;
/** Account notes live in Supabase Storage. Keep in sync with MAX_ATTACHMENT_BYTES in api/src/lib/notes.js. */
export const MAX_CLOUD_ATTACHMENT_SIZE = 10 * MB;
/** Local and guest notes sit in the browser's localStorage (about 5 MB in total), so stay small. */
export const MAX_LOCAL_ATTACHMENT_SIZE = 2 * MB;

export function maxAttachmentSize(cloud: boolean): number {
  return cloud ? MAX_CLOUD_ATTACHMENT_SIZE : MAX_LOCAL_ATTACHMENT_SIZE;
}
export const NOTE_ATTACHMENT_EXTENSIONS = [".pdf", ".doc", ".docx"] as const;

export interface NoteAttachment {
  name: string;
  size: number;
  /**
   * Where to read the file from: a `data:` URL for notes kept in this browser, or a short-lived
   * signed `https:` URL for notes stored through the API. Both work as a download link.
   */
  dataUrl: string;
}

export function validateNoteAttachmentFile(
  file: Pick<File, "name" | "size">,
  maxBytes: number = MAX_LOCAL_ATTACHMENT_SIZE,
): string | null {
  const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
  if (!NOTE_ATTACHMENT_EXTENSIONS.some((allowed) => allowed === extension)) {
    return "Choose a PDF or Word document (.doc or .docx).";
  }
  if (file.size > maxBytes) {
    return `This file is too large. Choose a document under ${maxBytes / MB} MB.`;
  }
  return null;
}
