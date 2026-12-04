import { useEffect, useRef, useState } from "react";
import { ImagePlus, Trash2, X } from "lucide-react";
import {
  AVATAR_PRESETS,
  getProfile,
  type AuthMode,
  type AvatarPreset,
  type Profile,
} from "@/lib/cloudnotes";
import { fileToAvatarDataUrl } from "@/lib/avatar-image";
import { NotesApiError, usesCloudNotes } from "@/lib/notes-service";
import { saveProfileEverywhere } from "@/lib/profile-service";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ProfileAvatar, PresetIcon } from "@/components/ProfileAvatar";
import { cn } from "@/lib/utils";

interface EditProfileModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** How the current session stores data (cloud account vs this browser). */
  mode: AuthMode | undefined;
  /** Fired with the saved profile so the sidebar updates immediately. */
  onSaved: (profile: Profile) => void;
  /** Fired when the API reports the account session has ended. */
  onSignedOut: () => void;
}

export function EditProfileModal({
  open,
  onOpenChange,
  mode,
  onSaved,
  onSignedOut,
}: EditProfileModalProps) {
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState("");
  const [preset, setPreset] = useState<AvatarPreset>("knight");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Load the stored profile whenever the modal opens.
  useEffect(() => {
    if (open) {
      const profile = getProfile();
      setName(profile.name);
      setAvatar(profile.avatar);
      setPreset(profile.preset);
      setError("");
    }
  }, [open]);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError("");
    try {
      setAvatar(await fileToAvatarDataUrl(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "That image could not be read.");
    }
  }

  async function handleSave() {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const saved = await saveProfileEverywhere(mode, {
        name: name.trim() || "Guest Wanderer",
        avatar,
        preset,
      });
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      if (err instanceof NotesApiError && err.isSignedOut) {
        onOpenChange(false);
        onSignedOut();
        return;
      }
      setError(err instanceof Error ? err.message : "Your profile could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">Edit Profile</DialogTitle>
          <DialogDescription>
            {usesCloudNotes(mode)
              ? "Your avatar and name are saved to your account and follow you to every device."
              : "Your avatar and name are stored locally on this device."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Current avatar + upload */}
          <div className="flex items-center gap-4">
            <ProfileAvatar
              profile={{ name, avatar, preset }}
              className="h-20 w-20 shrink-0 border border-border"
            />
            <div className="space-y-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileRef.current?.click()}
              >
                <ImagePlus className="h-4 w-4" />
                Upload photo
              </Button>
              {avatar && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-destructive"
                  onClick={() => setAvatar("")}
                >
                  <Trash2 className="h-4 w-4" />
                  Remove photo
                </Button>
              )}
              <p className="text-xs text-muted-foreground">
                PNG or JPG, resized to a small square.
              </p>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void handleFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>

          {/* Preset avatars */}
          <div className="space-y-2">
            <Label className="text-sm font-semibold">Or pick a preset avatar</Label>
            <div className="grid grid-cols-4 gap-3">
              {AVATAR_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPreset(p.id);
                    setAvatar("");
                  }}
                  className={cn(
                    "flex flex-col items-center gap-2 rounded-xl border p-3 transition-colors hover:bg-accent",
                    preset === p.id && !avatar
                      ? "border-primary bg-primary/5 ring-2 ring-ring"
                      : "border-border",
                  )}
                >
                  <PresetIcon preset={p.id} className="h-10 w-10" />
                  <span className="text-xs font-medium">{p.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Display name */}
          <div className="space-y-2">
            <Label htmlFor="display-name" className="text-sm font-semibold">
              Display name
            </Label>
            <Input
              id="display-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Alex Johnson"
              maxLength={40}
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            <X className="h-4 w-4" />
            Cancel
          </Button>
          <Button type="button" onClick={() => void handleSave()} disabled={saving}>
            {saving ? "Saving…" : "Save Changes"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
