const MB = 1024 * 1024;
/** Account notes live in Supabase Storage. Keep in sync with MAX_ATTACHMENT_BYTES in api/src/lib/notes.js. */
export const MAX_CLOUD_ATTACHMENT_SIZE = 10 * MB;
/** Local and guest notes sit in the browser's localStorage (about 5 MB in total), so stay small. */
export const MAX_LOCAL_ATTACHMENT_SIZE = 2 * MB;

export function maxAttachmentSize(cloud: boolean): number {
  return cloud ? MAX_CLOUD_ATTACHMENT_SIZE : MAX_LOCAL_ATTACHMENT_SIZE;
}
/** Keep in sync with ATTACHMENT_EXTENSIONS in api/src/lib/notes.js. SVG is left out on purpose (it can carry scripts). */
export const NOTE_IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".gif", ".webp"] as const;
export const NOTE_ATTACHMENT_EXTENSIONS = [
  ".pdf",
  ".doc",
  ".docx",
  ".ppt",
  ".pptx",
  ...NOTE_IMAGE_EXTENSIONS,
] as const;

/** Value for `<input type="file" accept>`. */
export const NOTE_ATTACHMENT_ACCEPT = NOTE_ATTACHMENT_EXTENSIONS.join(",");

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot).toLowerCase() : "";
}

export function isImageAttachment(name: string): boolean {
  return NOTE_IMAGE_EXTENSIONS.some((allowed) => allowed === extensionOf(name));
}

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
  const extension = extensionOf(file.name);
  if (!NOTE_ATTACHMENT_EXTENSIONS.some((allowed) => allowed === extension)) {
    return "Choose a PDF, Word, PowerPoint or image file (.pdf, .doc, .docx, .ppt, .pptx, .png, .jpg, .gif or .webp).";
  }
  if (file.size > maxBytes) {
    return `This file is too large. Choose a file under ${maxBytes / MB} MB.`;
  }
  return null;
}
