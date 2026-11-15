import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { checkFolderName, FOLDER_NAME_MAX, sameFolder } from "@/lib/folders";

interface NewFolderDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Folder names that already exist (built-in and custom). */
  existing: readonly string[];
  /** Creates the folder; throw an Error with a readable message to show it in the dialog. */
  onCreate: (name: string) => Promise<void>;
}

export function NewFolderDialog({ open, onOpenChange, existing, onCreate }: NewFolderDialogProps) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName("");
      setError("");
      setSaving(false);
    }
  }, [open]);

  async function submit() {
    const checked = checkFolderName(name);
    if ("error" in checked) {
      setError(checked.error);
      return;
    }
    if (existing.some((folder) => sameFolder(folder, checked.name))) {
      setError("You already have a folder with that name.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onCreate(checked.name);
      onOpenChange(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The folder could not be created.");
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New Folder</DialogTitle>
          <DialogDescription>
            Folders group your notes by subject. You can pick one when you write a note.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Label htmlFor="folder-name">Folder name</Label>
          <Input
            id="folder-name"
            autoFocus
            value={name}
            maxLength={FOLDER_NAME_MAX}
            onChange={(e) => {
              setName(e.target.value);
              setError("");
            }}
            placeholder="e.g. Machine Learning"
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter className="pt-3">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Creating…" : "Create Folder"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
