import { useEffect, useRef, useState } from "react";
import { Bold, Code, FileText, Italic, Link2, Paperclip, X } from "lucide-react";
import { type AuthMode, type Note } from "@/lib/cloudnotes";
import { createNote, NotesApiError, usesCloudNotes } from "@/lib/notes-service";
import {
  isImageAttachment,
  maxAttachmentSize,
  NOTE_ATTACHMENT_ACCEPT,
  validateNoteAttachmentFile,
  type NoteAttachment,
} from "@/lib/note-attachments";
import { shrinkImage } from "@/lib/image-compress";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ReminderFields } from "@/components/ReminderFields";
import {
  DEFAULT_REMIND_MINUTES,
  askForNotifications,
  fromLocalInputValue,
  notificationPermission,
} from "@/lib/reminders";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface NewNoteModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** How the current session stores notes (account API vs this browser). */
  mode: AuthMode | undefined;
  /** Folders to choose from (built-in and custom). */
  folders: readonly string[];
  /** Folder to preselect, for example the one currently open. */
  defaultFolder?: string | null;
  /** Fired with the saved note so the grid can show it. */
  onSaved: (note: Note) => void;
  /** Fired when the API reports the account session has ended. */
  onSignedOut: () => void;
}


export function NewNoteModal({
  open,
  onOpenChange,
  mode,
  folders,
  defaultFolder,
  onSaved,
  onSignedOut,
}: NewNoteModalProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<string>(defaultFolder ?? folders[0] ?? "General Study");
  const [body, setBody] = useState("");
  const [tags, setTags] = useState("");
  const [dueText, setDueText] = useState("");
  const [remindMinutes, setRemindMinutes] = useState(DEFAULT_REMIND_MINUTES);
  const [attachment, setAttachment] = useState<NoteAttachment | undefined>();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  // Each time the form opens, start on the open folder (if any).
  useEffect(() => {
    if (open && defaultFolder) setCategory(defaultFolder);
  }, [open, defaultFolder]);

  async function handleAttachment(picked: File | undefined) {
    if (!picked) return;
    // Big phone photos are shrunk first so they fit; other files are used as they are.
    const file = await shrinkImage(picked);
    const validationError = validateNoteAttachmentFile(file, maxAttachmentSize(usesCloudNotes(mode)));
    if (validationError) {
      setError(validationError);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAttachment({ name: file.name, size: file.size, dataUrl: reader.result });
        setError("");
      } else {
        setError("This file could not be read. Please try another one.");
      }
    };
    reader.onerror = () => setError("This file could not be read. Please try another one.");
    reader.readAsDataURL(file);
  }

  function wrapSelection(before: string, after: string) {
    const el = bodyRef.current;
    if (!el) return;
    const { selectionStart: start, selectionEnd: end, value } = el;
    const selected = value.slice(start, end);
    const next = value.slice(0, start) + before + selected + after + value.slice(end);
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, end + before.length);
    });
  }

  async function handleSave() {
    if (saving) return;
    if (!title.trim()) {
      setError("Give your note a title before saving.");
      return;
    }
    const dueAt = fromLocalInputValue(dueText);
    if (dueText && dueAt === null) {
      setError("Choose a valid deadline date and time, or clear it.");
      return;
    }
    // Asking must happen while the click that started this save is still fresh.
    if (dueAt !== null && notificationPermission() === "default") void askForNotifications();
    setSaving(true);
    setError("");
    try {
      const saved = await createNote(mode, {
        title: title.trim(),
        category,
        body: body.trim(),
        tags: tags
          .split(",")
          .map((t) => t.trim().replace(/^#/, ""))
          .filter(Boolean),
        ...(attachment ? { attachment } : {}),
        ...(dueAt !== null ? { dueAt, remindMinutes } : {}),
      });
      setTitle("");
      setBody("");
      setTags("");
      setDueText("");
      setRemindMinutes(DEFAULT_REMIND_MINUTES);
      setAttachment(undefined);
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof NotesApiError && err.isSignedOut) {
        onOpenChange(false);
        onSignedOut();
        return;
      }
      setError(err instanceof Error ? err.message : "The note could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">New Study Note</DialogTitle>
          <DialogDescription>
            {usesCloudNotes(mode)
              ? "Notes are saved to your CloudNotes account and follow you to every device."
              : "Notes are saved in this browser. Register or sign in to keep them in your account."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="note-title">Title</Label>
            <Input
              id="note-title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setError("");
              }}
              placeholder="Enter note title..."
            />
          </div>

          <div className="space-y-2">
            <Label>Subject Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Pick a category" />
              </SelectTrigger>
              <SelectContent>
                {folders.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Markdown Body</Label>
            <div className="flex items-center gap-1 rounded-md border border-border bg-muted/60 px-2 py-1.5">
              {[
                { label: "H1", before: "# ", after: "" },
                { label: "H2", before: "## ", after: "" },
                { label: "B", icon: Bold, before: "**", after: "**" },
                { label: "I", icon: Italic, before: "_", after: "_" },
                { label: "Code", icon: Code, before: "`", after: "`" },
                { label: "Link", icon: Link2, before: "[", after: "](https://)" },
              ].map((t) => (
                <button
                  key={t.label}
                  type="button"
                  onClick={() => wrapSelection(t.before, t.after)}
                  className="flex h-7 w-7 items-center justify-center rounded text-xs font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  title={t.label}
                >
                  {t.icon ? <t.icon className="h-3.5 w-3.5" /> : t.label}
                </button>
              ))}
            </div>
            <Textarea
              ref={bodyRef}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={"Write your note in Markdown here...\nUse ** for bold, etc."}
              className="min-h-40"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="note-tags">Tags</Label>
            <Input
              id="note-tags"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="e.g. #Azure, #Database (comma separated)"
            />
          </div>

          <ReminderFields
            idPrefix="new"
            dueText={dueText}
            remindMinutes={remindMinutes}
            onDueChange={setDueText}
            onRemindChange={setRemindMinutes}
            disabled={saving}
          />

          <div className="space-y-2">
            <Label>Attachment <span className="font-normal text-muted-foreground">(optional)</span></Label>
            <input
              ref={fileRef}
              type="file"
              accept={NOTE_ATTACHMENT_ACCEPT}
              className="hidden"
              onChange={(event) => {
                void handleAttachment(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            {attachment ? (
              <div className="flex min-w-0 items-center gap-3 rounded-md border border-border bg-muted/40 px-3 py-2">
                {isImageAttachment(attachment.name) ? (
                  <img
                    src={attachment.dataUrl}
                    alt=""
                    className="h-12 w-12 shrink-0 rounded object-cover"
                  />
                ) : (
                  <FileText className="h-4 w-4 shrink-0 text-primary" />
                )}
                <span className="min-w-0 flex-1 truncate text-sm" title={attachment.name}>
                  {attachment.name}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {(attachment.size / 1024).toFixed(0)} KB
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove attachment"
                  onClick={() => setAttachment(undefined)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}>
                <Paperclip className="h-4 w-4" />
                Add a photo or document
              </Button>
            )}
            <p className="text-xs text-muted-foreground">
              Photo, PDF, Word or PowerPoint · up to {maxAttachmentSize(usesCloudNotes(mode)) / (1024 * 1024)} MB ·{" "}
              {usesCloudNotes(mode) ? "stored in your account" : "stored on this device"}
            </p>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void handleSave()} disabled={saving}>
            {saving ? "Saving…" : "Save Note"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
