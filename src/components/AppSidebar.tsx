import {
  Bell,
  ChevronRight,
  Clock,
  Cloud,
  FileText,
  Folder,
  FolderPlus,
  ListTodo,
  LogOut,
  Plus,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type { AuthMode, Profile } from "@/lib/cloudnotes";
import { folderTone } from "@/lib/folders";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { cn } from "@/lib/utils";

/** The top-level views in the sidebar. A folder is chosen separately (see `activeFolder`). */
export type Section = "all" | "favorites" | "categories" | "recent" | "reminders" | "trash";

const NAV_ITEMS: { id: Section; label: string; icon: typeof FileText }[] = [
  { id: "all", label: "All Notes", icon: FileText },
  { id: "favorites", label: "Favorites", icon: Star },
  { id: "categories", label: "Categories", icon: ListTodo },
  { id: "recent", label: "Recent", icon: Clock },
  { id: "reminders", label: "Reminders", icon: Bell },
  { id: "trash", label: "Trash", icon: Trash2 },
];

interface AppSidebarProps {
  profile: Profile;
  /** Number of notes behind each nav item (Categories has none). */
  sectionCounts: Partial<Record<Section, number>>;
  /** Every folder to list, built-in first. */
  folders: string[];
  folderCounts: Record<string, number>;
  /** True for a folder the person made (the built-in ones cannot be deleted). */
  isRemovable: (folder: string) => boolean;
  section: Section;
  activeFolder: string | null;
  onSelectSection: (section: Section) => void;
  onSelectFolder: (folder: string) => void;
  onNewFolder: () => void;
  onRemoveFolder: (folder: string) => void;
  onOpenProfile: () => void;
  /** Session type: "account" notes sync through the API, others stay in this browser. */
  mode: AuthMode | undefined;
  onSignOut: () => void;
  /** Phones only: whether the slide-out menu is showing. The sidebar is always visible from md up. */
  open: boolean;
  onClose: () => void;
}

export function AppSidebar({
  profile,
  sectionCounts,
  folders,
  folderCounts,
  isRemovable,
  section,
  activeFolder,
  onSelectSection,
  onSelectFolder,
  onNewFolder,
  onRemoveFolder,
  onOpenProfile,
  mode,
  onSignOut,
  open,
  onClose,
}: AppSidebarProps) {
  return (
    <aside
      className={cn(
        "parchment-panel fortress-scroll fixed inset-y-0 left-0 z-40 flex h-screen w-72 max-w-[85vw] shrink-0 flex-col transition-transform duration-200 md:static md:z-auto md:max-w-none md:translate-x-0",
        open ? "translate-x-0 shadow-2xl" : "-translate-x-full md:shadow-none",
      )}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close menu"
        className="absolute right-6 top-5 z-10 rounded-lg p-2 text-fortress-ink md:hidden"
      >
        <X className="h-5 w-5" />
      </button>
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
        {NAV_ITEMS.map((item) => {
          const active = section === item.id && !activeFolder;
          const count = sectionCounts[item.id];
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "parchment-hover flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-fortress-ink transition-colors",
                active && "bg-fortress-steel/25 font-semibold",
              )}
            >
              <item.icon className={cn("h-4.5 w-4.5", active && "text-fortress-steel")} />
              {item.label}
              {count !== undefined && (
                <span className="ml-auto text-xs text-fortress-ink/60">{count}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Folders */}
      <div className="fortress-scroll mt-6 flex-1 overflow-y-auto px-3">
        <p className="px-3 pb-1 font-display text-xs font-bold uppercase tracking-widest text-fortress-ink/60">
          Folders
        </p>
        <div className="space-y-0.5">
          {folders.map((folder) => (
            <div key={folder} className="group relative">
              <button
                type="button"
                onClick={() => onSelectFolder(folder)}
                className={cn(
                  "parchment-hover flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-fortress-ink transition-colors",
                  activeFolder === folder && "bg-fortress-steel/25 font-semibold",
                )}
              >
                <Folder className={cn("h-4.5 w-4.5 shrink-0", folderTone(folder).icon)} />
                <span className="truncate">{folder}</span>
                <span className="ml-auto text-xs text-fortress-ink/60 group-hover:opacity-0">
                  {folderCounts[folder] ?? 0}
                </span>
              </button>
              {isRemovable(folder) && (
                <button
                  type="button"
                  onClick={() => onRemoveFolder(folder)}
                  aria-label={`Delete folder ${folder}`}
                  title="Delete folder"
                  className="absolute right-2 top-1/2 hidden -translate-y-1/2 rounded p-1 text-fortress-ink/60 hover:bg-fortress-ink/10 hover:text-fortress-ink focus-visible:block group-hover:block"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={onNewFolder}
            className="parchment-hover flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-fortress-ink/70 transition-colors"
          >
            <FolderPlus className="h-4.5 w-4.5" />
            New Folder
          </button>
        </div>
      </div>

      {/* Footer: sync + profile pill */}
      <div className="border-t border-fortress-ink/20 px-4 py-4">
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
