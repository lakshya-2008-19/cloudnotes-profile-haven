import { Feather, GraduationCap, Sword, Wand2 } from "lucide-react";
import { AVATAR_PRESETS, type AvatarPreset, type Profile } from "@/lib/cloudnotes";
import { cn } from "@/lib/utils";

const PRESET_STYLE: Record<AvatarPreset, { icon: typeof Sword; className: string }> = {
  knight: { icon: Sword, className: "bg-folder-blue/15 text-folder-blue" },
  scholar: { icon: GraduationCap, className: "bg-folder-amber/15 text-folder-amber" },
  wizard: { icon: Wand2, className: "bg-folder-purple/15 text-folder-purple" },
  scribe: { icon: Feather, className: "bg-folder-green/15 text-folder-green" },
};

interface ProfileAvatarProps {
  profile: Profile;
  className?: string;
  iconClassName?: string;
}

/** Uploaded photo wins; otherwise the chosen preset icon. */
export function ProfileAvatar({ profile, className, iconClassName }: ProfileAvatarProps) {
  if (profile.avatar) {
    return (
      <img
        src={profile.avatar}
        alt={`${profile.name}'s avatar`}
        className={cn("rounded-full object-cover", className)}
      />
    );
  }
  const preset = PRESET_STYLE[profile.preset] ?? PRESET_STYLE.knight;
  const Icon = preset.icon;
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-full",
        preset.className,
        className,
      )}
    >
      <Icon className={cn("h-1/2 w-1/2", iconClassName)} />
    </span>
  );
}

export function PresetIcon({ preset, className }: { preset: AvatarPreset; className?: string }) {
  const { icon: Icon, className: tone } = PRESET_STYLE[preset] ?? PRESET_STYLE.knight;
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-full",
        tone,
        className,
      )}
    >
      <Icon className="h-1/2 w-1/2" />
    </span>
  );
}

export { AVATAR_PRESETS };
