import { useRef, useState } from "react";
import { Bold, Code, Italic, Link2 } from "lucide-react";
import { addNote, NOTE_CATEGORIES } from "@/lib/cloudnotes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  /** Fired after a note is added so the grid can refresh. */
  onSaved: () => void;
}

const TOOLBAR: { label: string; icon: typeof Bold; before: string; after: string }[] = [
  { label: "H1", icon: null, before: "# ", after: "" },
  { label: "H2", icon: null, icon: undefined, before: "## ", after: "" },
] as never; // replaced below — kept simple with explicit render

export function NewNoteModal({ open, onOpenChange, onSaved }: NewNoteModalProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<string>(NOTE_CATEGORIES[0]);
  const [body, setBody] = useState("");
  const [tags, setTags] = useState("");
  const [error, setError] = useState("");
  const bodyRef = useRef<HTMLTextAreaElement>(null);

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

  function handleSave() {
    if (!title.trim()) {
      setError("Give your note a title before saving.");
      return;
    }
    addNote({
      title: title.trim(),
      category,
      body: body.trim(),
      tags: tags
        .split(",")
        .map((t) => t.trim().replace(/^#/, ""))
        .filter(Boolean),
    });
    setTitle("");
    setBody("");
    setTags("");
    setError("");
    onSaved();
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">New Study Note</DialogTitle>
          <DialogDescription>Notes are saved locally, ready to sync to Azure later.</DialogDescription>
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
                {NOTE_CATEGORIES.map((c) => (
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

          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSave}>
            Save to Cosmos DB
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
