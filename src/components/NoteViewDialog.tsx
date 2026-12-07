import { useEffect, useState } from "react";
import { CalendarPlus, Bell, FileText, Folder } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ReminderFields } from "@/components/ReminderFields";
import type { AuthMode, Note } from "@/lib/cloudnotes";
import { folderTone } from "@/lib/folders";
import { NotesApiError, updateNote } from "@/lib/notes-service";
import {
  DEFAULT_REMIND_MINUTES,
  askForNotifications,
  dueState,
  downloadIcs,
  formatDue,
  fromLocalInputValue,
  notificationPermission,
  toLocalInputValue,
} from "@/lib/reminders";
import { isImageAttachment } from "@/lib/note-attachments";
import { cn } from "@/lib/utils";

interface NoteViewDialogProps {
  /** The note to show; null keeps the dialog closed. */
  note: Note | null;
  mode: AuthMode | undefined;
  onClose: () => void;
  /** Called with the note after its reminder changed so the lists stay current. */
  onChanged: (note: Note) => void;
  /** Called when the API reports the account session has ended. */
  onSignedOut: () => void;
}

const TONES = {
  overdue: "border-red-300 bg-red-50 text-red-700",
  soon: "border-amber-300 bg-amber-50 text-amber-800",
  later: "border-blue-200 bg-blue-50 text-blue-700",
} as const;

/** Shows a whole note (however long) and lets the person set or change its deadline reminder. */
export function NoteViewDialog({ note, mode, onClose, onChanged, onSignedOut }: NoteViewDialogProps) {
  const [dueText, setDueText] = useState("");
  const [remindMinutes, setRemindMinutes] = useState(DEFAULT_REMIND_MINUTES);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const noteId = note?.id;
  const noteDue = note?.dueAt;
  const noteRemind = note?.remindMinutes;
  // Reset the form whenever a different note (or a saved reminder) is shown.
  useEffect(() => {
    setDueText(typeof noteDue === "number" ? toLocalInputValue(noteDue) : "");
    setRemindMinutes(noteRemind ?? DEFAULT_REMIND_MINUTES);
    setError("");
  }, [noteId, noteDue, noteRemind]);

  async function save(dueAt: number | null) {
    if (!note || saving) return;
    setSaving(true);
    setError("");
    try {
      const updated = await updateNote(
        mode,
        note.id,
        dueAt === null ? { dueAt: null } : { dueAt, remindMinutes },
      );
      onChanged(updated);
      if (dueAt !== null && notificationPermission() === "default") void askForNotifications();
      toast(dueAt === null ? "Reminder removed" : "Reminder saved");
    } catch (caught) {
      if (caught instanceof NotesApiError && caught.isSignedOut) {
        onClose();
        onSignedOut();
        return;
      }
      setError(caught instanceof Error ? caught.message : "The reminder could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  function handleSave() {
    const dueAt = fromLocalInputValue(dueText);
    if (dueAt === null) {
      setError("Pick a deadline date and time first.");
      return;
    }
    void save(dueAt);
  }

  const trashed = Boolean(note?.deletedAt);
  const pickedDue = fromLocalInputValue(dueText);
  const unchanged = pickedDue === (note?.dueAt ?? null) && remindMinutes === (noteRemind ?? DEFAULT_REMIND_MINUTES);

  return (
    <Dialog open={note !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[90vh] grid-cols-[minmax(0,1fr)] flex-col gap-4 overflow-y-auto sm:max-w-3xl">
        {note && (
          <>
            <DialogHeader className="shrink-0">
              <DialogTitle className="break-words pr-6 text-2xl font-bold">{note.title}</DialogTitle>
              <DialogDescription asChild>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold",
                      folderTone(note.category).chip,
                    )}
                  >
                    <Folder className="h-3 w-3" />
                    {note.category}
                  </span>
                  {note.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground"
                    >
                      #{tag}
                    </span>
                  ))}
                  {typeof note.dueAt === "number" && !trashed && (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold",
                        TONES[dueState(note.dueAt)],
                      )}
                    >
                      <Bell className="h-3 w-3" />
                      {dueState(note.dueAt) === "overdue" ? "Overdue · " : "Due "}
                      {formatDue(note.dueAt)}
                    </span>
                  )}
                </div>
              </DialogDescription>
            </DialogHeader>

            {/* The whole note scrolls here, so even a very long one can be read to the end. */}
            <div
              className="max-h-[40vh] min-h-[8rem] flex-1 overflow-y-auto rounded-lg border border-border bg-muted/30 p-4 sm:max-h-none"
              tabIndex={0}
              aria-label="Note text"
            >
              {note.body.trim() ? (
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{note.body}</p>
              ) : (
                <p className="text-sm italic text-muted-foreground">This note has no text.</p>
              )}
            </div>

            {note.attachment && !trashed && isImageAttachment(note.attachment.name) && (
              <img
                src={note.attachment.dataUrl}
                alt={note.attachment.name}
                className="max-h-[45vh] w-full shrink-0 rounded-lg border border-border bg-muted/30 object-contain"
              />
            )}

            {note.attachment && !trashed && (
              <a
                href={note.attachment.dataUrl}
                download={note.attachment.name}
                className="inline-flex max-w-full shrink-0 items-center gap-2 self-start text-sm font-medium text-primary hover:underline"
              >
                <FileText className="h-4 w-4 shrink-0" />
                <span className="truncate">{note.attachment.name}</span>
              </a>
            )}

            {!trashed && (
              <div className="shrink-0 space-y-3 rounded-lg border border-border p-3">
                <ReminderFields
                  idPrefix="view"
                  dueText={dueText}
                  remindMinutes={remindMinutes}
                  onDueChange={(value) => {
                    setDueText(value);
                    setError("");
                  }}
                  onRemindChange={setRemindMinutes}
                  disabled={saving}
                />
                {error && (
                  <p role="alert" className="text-sm font-medium text-red-600">
                    {error}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" onClick={handleSave} disabled={saving || !dueText || unchanged}>
                    {saving ? "Saving…" : typeof note.dueAt === "number" ? "Update reminder" : "Set reminder"}
                  </Button>
                  {typeof note.dueAt === "number" && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => void save(null)} disabled={saving}>
                        Remove reminder
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => downloadIcs(note)}>
                        <CalendarPlus className="h-4 w-4" />
                        Add to calendar
                      </Button>
                    </>
                  )}
                </div>
                {typeof note.dueAt === "number" && (
                  <p className="text-xs text-muted-foreground">
                    CloudNotes alerts you while it is open. “Add to calendar” saves a file your phone or
                    computer calendar can use to alert you even when CloudNotes is closed.
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
