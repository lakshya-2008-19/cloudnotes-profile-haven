import {
  ChevronRight,
  Clock,
  Cloud,
  FileText,
  Folder,
  FolderPlus,
  Github,
  ListTodo,
  LogOut,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import type { AuthMode, Profile } from "@/lib/cloudnotes";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { label: "All Notes", icon: FileText },
  { label: "Favorites", icon: Star },
  { label: "Categories", icon: ListTodo },
  { label: "Recent", icon: Clock },
  { label: "Trash", icon: Trash2 },
];

const FOLDERS = [
  { label: "Azure Services", tone: "text-folder-blue" },
  { label: "Algorithms", tone: "text-folder-purple" },
  { label: "Databases", tone: "text-folder-green" },
  { label: "General Study", tone: "text-folder-amber" },
];

interface AppSidebarProps {
  profile: Profile;
  noteCount: number;
  folderCounts: Record<string, number>;
  activeFolder: string | null;
  onSelectFolder: (folder: string | null) => void;
  onOpenProfile: () => void;
  /** Session type: "account" notes sync through the API, others stay in this browser. */
  mode: AuthMode | undefined;
  onSignOut: () => void;
}

export function AppSidebar({
  profile,
  noteCount,
  folderCounts,
  activeFolder,
  onSelectFolder,
  onOpenProfile,
  mode,
  onSignOut,
}: AppSidebarProps) {
  return (
    <aside className="parchment-panel fortress-scroll flex h-screen w-72 shrink-0 flex-col">
      {/* Brand */}
      <div className="flex items-center gap-2.5 px-5 pt-6">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-fortress-gold bg-fortress-night">
          <Cloud className="h-5 w-5 text-fortress-mist" />
        </span>
        <span className="font-display text-lg font-bold tracking-wide text-fortress-ink">
          CloudNotes
        </span>
      </div>
      <div className="px-5 pt-3">
        <span className="inline-flex items-center gap-1.5 rounded-md border border-fortress-ink/25 bg-fortress-steel/20 px-2 py-1 text-xs font-semibold text-fortress-ink">
          <Cloud className="h-3.5 w-3.5 text-fortress-steel" />
          {mode === "account" ? "Signed in · synced" : "Local notes"}
        </span>
      </div>

      {/* Primary nav */}
      <nav className="mt-5 space-y-0.5 px-3">
        {NAV_ITEMS.map((item, i) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onSelectFolder(null)}
            className={cn(
              "parchment-hover flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-fortress-ink transition-colors",
              i === 0 && !activeFolder && "bg-fortress-steel/25 font-semibold",
            )}
          >
            <item.icon className={cn("h-4.5 w-4.5", i === 0 && !activeFolder && "text-fortress-steel")} />
            {item.label}
            {item.label === "All Notes" && (
              <span className="ml-auto text-xs text-fortress-ink/60">{noteCount}</span>
            )}
          </button>
        ))}
      </nav>

      {/* Folders */}
      <div className="fortress-scroll mt-6 flex-1 overflow-y-auto px-3">
        <p className="px-3 pb-1 font-display text-xs font-bold uppercase tracking-widest text-fortress-ink/60">
          Folders
        </p>
        <div className="space-y-0.5">
          {FOLDERS.map((folder) => (
            <button
              key={folder.label}
              type="button"
              onClick={() => onSelectFolder(folder.label)}
              className={cn(
                "parchment-hover flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-fortress-ink transition-colors",
                activeFolder === folder.label && "bg-fortress-steel/25 font-semibold",
              )}
            >
              <Folder className={cn("h-4.5 w-4.5", folder.tone)} />
              <span className="truncate">{folder.label}</span>
              <span className="ml-auto text-xs text-fortress-ink/60">
                {folderCounts[folder.label] ?? 0}
              </span>
            </button>
          ))}
          <button
            type="button"
            className="parchment-hover flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-fortress-ink/70 transition-colors"
          >
            <FolderPlus className="h-4.5 w-4.5" />
            New Folder
          </button>
        </div>
      </div>

      {/* Footer: sync + profile pill */}
      <div className="border-t border-fortress-ink/20 px-4 py-4">
        <div className="flex items-center gap-2 pb-3 text-sm text-fortress-ink">
          <Github className="h-4.5 w-4.5" />
          <span className="font-semibold">GitHub Sync:</span>
          <span className="font-semibold text-folder-green">Active</span>
          <span className="h-2 w-2 rounded-full bg-folder-green" />
        </div>
        <button
          type="button"
          onClick={onOpenProfile}
          title="Edit profile"
          className="parchment-hover flex w-full items-center gap-3 rounded-xl border border-fortress-ink/35 bg-fortress-parchment-deep/60 px-3 py-2.5 text-left transition-colors"
        >
          <ProfileAvatar
            profile={profile}
            className="h-9 w-9 border border-fortress-ink/30"
          />
          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-fortress-ink">
            {profile.name}
          </span>
          <ChevronRight className="h-4 w-4 text-fortress-ink/60" />
        </button>
        <button
          type="button"
          onClick={onOpenProfile}
          className="parchment-hover mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 font-display text-xs font-semibold text-fortress-ink/70 transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          Edit Profile
        </button>
        <button
          type="button"
          onClick={onSignOut}
          className="parchment-hover mt-1 flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 font-display text-xs font-semibold text-fortress-ink/70 transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </aside>
  );
}
