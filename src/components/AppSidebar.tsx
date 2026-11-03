import {
  ChevronRight,
  Clock,
  Cloud,
  FileText,
  Folder,
  FolderPlus,
  Github,
  ListTodo,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import type { Profile } from "@/lib/cloudnotes";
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
}

export function AppSidebar({
  profile,
  noteCount,
  folderCounts,
  activeFolder,
  onSelectFolder,
  onOpenProfile,
}: AppSidebarProps) {
  return (
    <aside className="flex h-screen w-72 shrink-0 flex-col border-r border-border bg-card">
      {/* Brand */}
      <div className="flex items-center gap-2 px-5 pt-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10">
          <Cloud className="h-5 w-5 text-primary" />
        </span>
        <span className="text-lg font-bold tracking-tight">CloudNotes</span>
      </div>
      <div className="px-5 pt-3">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-folder-blue/10 px-2 py-1 text-xs font-semibold text-folder-blue">
          <Cloud className="h-3.5 w-3.5" />
          Connected to Azure
        </span>
      </div>

      {/* Primary nav */}
      <nav className="mt-4 space-y-0.5 px-3">
        {NAV_ITEMS.map((item, i) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onSelectFolder(null)}
            className={cn(
              "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors hover:bg-accent",
              i === 0 && !activeFolder ? "bg-primary/10 text-primary" : "text-foreground",
            )}
          >
            <item.icon className="h-4.5 w-4.5" />
            {item.label}
            {item.label === "All Notes" && (
              <span className="ml-auto text-xs text-muted-foreground">{noteCount}</span>
            )}
          </button>
        ))}
      </nav>

      {/* Folders */}
      <div className="mt-6 flex-1 overflow-y-auto px-3">
        <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Folders
        </p>
        <div className="space-y-0.5">
          {FOLDERS.map((folder) => (
            <button
              key={folder.label}
              type="button"
              onClick={() => onSelectFolder(folder.label)}
              className={cn(
                "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-accent",
                activeFolder === folder.label ? "bg-primary/10 text-primary" : "text-foreground",
              )}
            >
              <Folder className={cn("h-4.5 w-4.5", folder.tone)} />
              <span className="truncate">{folder.label}</span>
              <span className="ml-auto text-xs text-muted-foreground">
                {folderCounts[folder.label] ?? 0}
              </span>
            </button>
          ))}
          <button
            type="button"
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent"
          >
            <FolderPlus className="h-4.5 w-4.5" />
            New Folder
          </button>
        </div>
      </div>

      {/* Footer: sync + profile pill */}
      <div className="border-t border-border px-4 py-4">
        <div className="flex items-center gap-2 pb-3 text-sm">
          <Github className="h-4.5 w-4.5" />
          <span className="font-semibold">GitHub Sync:</span>
          <span className="font-semibold text-folder-green">Active</span>
          <span className="h-2 w-2 rounded-full bg-folder-green" />
        </div>
        <button
          type="button"
          onClick={onOpenProfile}
          className="flex w-full items-center gap-3 rounded-xl border border-border bg-background px-3 py-2.5 text-left transition-colors hover:bg-accent"
          title="Edit profile"
        >
          <ProfileAvatar profile={profile} className="h-9 w-9 border border-border" />
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{profile.name}</span>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </button>
        <button
          type="button"
          onClick={onOpenProfile}
          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <Plus className="h-3.5 w-3.5" />
          Edit profile
        </button>
      </div>
    </aside>
  );
}
