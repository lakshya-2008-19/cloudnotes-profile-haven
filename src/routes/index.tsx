import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Bookmark,
  Cloud,
  FileText,
  Folder,
  LayoutGrid,
  List,
  MoreVertical,
  Paperclip,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import {
  applyAzureSession,
  clearAuth,
  excerptOf,
  fetchAzurePrincipal,
  getAuth,
  getProfile,
  NOTE_CATEGORIES,
  signOut,
  type AuthMode,
  type Note,
  type Profile,
} from "@/lib/cloudnotes";
import { loadNotes, NotesApiError, removeNote, usesCloudNotes } from "@/lib/notes-service";
import { syncProfileOnLoad } from "@/lib/profile-service";
import { AppSidebar } from "@/components/AppSidebar";
import { EditProfileModal } from "@/components/EditProfileModal";
import { NewNoteModal } from "@/components/NewNoteModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CloudNotes — My Study Notes" },
      {
        name: "description",
        content:
          "CloudNotes study dashboard: organize Azure, algorithm and database notes in folders, and keep your profile in sync.",
      },
      { property: "og:title", content: "CloudNotes — My Study Notes" },
      {
        property: "og:description",
        content: "Organize your study notes in subject folders with CloudNotes.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap",
      },
    ],
  }),
  component: Dashboard,
});

const FOLDER_TONE: Record<string, { icon: string; chip: string }> = {
  "Azure Services": { icon: "text-folder-blue", chip: "bg-folder-blue/10 text-folder-blue" },
  Algorithms: { icon: "text-folder-purple", chip: "bg-folder-purple/10 text-folder-purple" },
  Databases: { icon: "text-folder-green", chip: "bg-folder-green/10 text-folder-green" },
  "General Study": { icon: "text-folder-amber", chip: "bg-folder-amber/10 text-folder-amber" },
};

function Dashboard() {
  const navigate = useNavigate();
  const [hydrated, setHydrated] = useState(false);
  const [profile, setProfile] = useState<Profile>({
    name: "Guest Wanderer",
    avatar: "",
    preset: "knight",
  });
  const [notes, setNotes] = useState<Note[]>([]);
  const [mode, setMode] = useState<AuthMode | undefined>();
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [activeFolder, setActiveFolder] = useState<string | null>(null);
  const [newNoteOpen, setNewNoteOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const leaveToLogin = useCallback(() => {
    clearAuth();
    void navigate({ to: "/login", replace: true });
  }, [navigate]);

  const reloadNotes = useCallback(
    async (authMode: AuthMode) => {
      setLoadError("");
      try {
        setNotes(await loadNotes(authMode));
      } catch (error) {
        if (error instanceof NotesApiError && error.isSignedOut) {
          leaveToLogin();
          return;
        }
        setLoadError(error instanceof Error ? error.message : "Your notes could not be loaded.");
      }
    },
    [leaveToLogin],
  );

  // Toggle state between Login View and Dashboard View.
  useEffect(() => {
    let cancelled = false;
    async function start() {
      let auth = getAuth();
      if (!auth) {
        void navigate({ to: "/login", replace: true });
        return;
      }
      // An "azure" flag is only trusted while Static Web Apps still reports a signed-in user.
      if (auth.mode === "azure") {
        const principal = await fetchAzurePrincipal();
        if (!principal) {
          if (!cancelled) leaveToLogin();
          return;
        }
        // Keep the profile tied to the account that is actually signed in.
        if (auth.userId !== principal.userId) {
          applyAzureSession(principal);
          auth = getAuth() ?? auth;
        }
      }
      if (cancelled) return;
      setProfile(getProfile());
      setMode(auth.mode);
      // Azure accounts keep their name and photo in the cloud; load them in the background.
      void syncProfileOnLoad(auth.mode)
        .then((synced) => {
          if (!cancelled) setProfile(synced);
        })
        .catch((error: unknown) => {
          if (error instanceof NotesApiError && error.isSignedOut) leaveToLogin();
          // Any other failure keeps the profile already stored in this browser.
        });
      await reloadNotes(auth.mode);
      if (!cancelled) setHydrated(true);
    }
    void start();
    return () => {
      cancelled = true;
    };
  }, [navigate, leaveToLogin, reloadNotes]);

  const folderCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const note of notes) counts[note.category] = (counts[note.category] ?? 0) + 1;
    return counts;
  }, [notes]);

  const visibleNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes
      .filter((n) => (activeFolder ? n.category === activeFolder : true))
      .filter((n) =>
        q
          ? n.title.toLowerCase().includes(q) ||
            n.body.toLowerCase().includes(q) ||
            n.tags.some((t) => t.toLowerCase().includes(q))
          : true,
      );
  }, [notes, search, activeFolder]);

  async function handleDelete(id: string) {
    try {
      await removeNote(mode, id);
      setNotes((current) => current.filter((note) => note.id !== id));
      toast("Note deleted");
    } catch (error) {
      if (error instanceof NotesApiError && error.isSignedOut) {
        leaveToLogin();
        return;
      }
      toast.error(error instanceof Error ? error.message : "The note could not be deleted.");
    }
  }

  if (!hydrated) {
    return <div className="min-h-screen bg-background" />;
  }

  return (
    <div className="flex min-h-screen bg-background">
      <AppSidebar
        profile={profile}
        noteCount={notes.length}
        folderCounts={folderCounts}
        activeFolder={activeFolder}
        onSelectFolder={setActiveFolder}
        onOpenProfile={() => setProfileOpen(true)}
        mode={mode}
        onSignOut={() => signOut(mode)}
      />

      <main className="min-w-0 flex-1 px-8 py-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">My Study Notes</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Dashboard / {activeFolder ?? "All Notes"}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative w-72">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search notes, tags, or folders..."
                className="pl-9"
              />
            </div>
            <Button onClick={() => setNewNoteOpen(true)}>
              <Plus className="h-4 w-4" />
              New Note
            </Button>
            <div className="flex rounded-lg border border-border bg-card p-1">
              <button
                type="button"
                onClick={() => setView("grid")}
                aria-label="Grid view"
                className={cn(
                  "rounded-md p-1.5 transition-colors",
                  view === "grid" ? "bg-primary/10 text-primary" : "text-muted-foreground",
                )}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setView("list")}
                aria-label="List view"
                className={cn(
                  "rounded-md p-1.5 transition-colors",
                  view === "list" ? "bg-primary/10 text-primary" : "text-muted-foreground",
                )}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {loadError && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            <span>{loadError}</span>
            <Button size="sm" variant="outline" onClick={() => mode && void reloadNotes(mode)}>
              Try again
            </Button>
          </div>
        )}

        {/* Subject folders */}
        <section className="mt-6">
          <h2 className="text-xl font-bold">Subject Folders</h2>
          <div className="mt-3 flex flex-wrap gap-4">
            {NOTE_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveFolder(activeFolder === cat ? null : cat)}
                className={cn(
                  "flex min-w-56 items-center gap-3 rounded-xl border bg-card px-4 py-3.5 text-left transition-shadow hover:shadow-md",
                  activeFolder === cat ? "border-primary ring-2 ring-ring" : "border-border",
                )}
              >
                <Folder className={cn("h-6 w-6", FOLDER_TONE[cat]?.icon)} />
                <span className="font-semibold">{cat}</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {folderCounts[cat] ?? 0} notes
                </span>
              </button>
            ))}
            <button
              type="button"
              className="flex min-w-40 items-center justify-center rounded-xl border-2 border-dashed border-border px-4 py-3.5 text-sm font-semibold text-muted-foreground transition-colors hover:border-primary hover:text-primary"
            >
              Add New
            </button>
          </div>
        </section>

        {/* Notes */}
        <section className="mt-6 pb-10">
          <h2 className="text-xl font-bold">Recent Notes</h2>
          {visibleNotes.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
              No notes match this view yet. Create your first one with “New Note”.
            </p>
          ) : view === "grid" ? (
            <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {visibleNotes.map((note) => (
                <article
                  key={note.id}
                  className="relative flex flex-col rounded-xl border border-border bg-card p-4 shadow-sm transition-shadow hover:shadow-md"
                >
                  <div className="absolute right-3 top-3 flex items-center gap-1">
                    <button
                      type="button"
                      aria-label="Bookmark note"
                      className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    >
                      <Bookmark className="h-4 w-4" />
                    </button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label="Note actions"
                          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={() => void handleDelete(note.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                          Delete note
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  <span className="inline-flex items-center gap-1 self-start rounded-full bg-folder-green/10 px-2 py-0.5 text-[11px] font-semibold text-folder-green">
                    <Cloud className="h-3 w-3" />
                    {usesCloudNotes(mode) ? "Saved to Azure ✓" : "Saved on this device"}
                  </span>

                  <h3 className="mt-2 pr-16 text-lg font-bold leading-snug">{note.title}</h3>
                  {note.tags[0] && (
                    <span
                      className={cn(
                        "mt-1.5 inline-flex self-start rounded-md px-2 py-0.5 text-xs font-semibold",
                        FOLDER_TONE[note.category]?.chip ?? "bg-muted text-muted-foreground",
                      )}
                    >
                      #{note.tags[0]}
                    </span>
                  )}
                  <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">
                    {excerptOf(note.body)}
                  </p>

                  {note.attachment && (
                    <a
                      href={note.attachment.dataUrl}
                      download={note.attachment.name}
                      className="mt-3 inline-flex max-w-full items-center gap-2 self-start text-sm font-medium text-primary hover:underline"
                      title={`Download ${note.attachment.name}`}
                    >
                      <FileText className="h-4 w-4 shrink-0" />
                      <span className="truncate">{note.attachment.name}</span>
                    </a>
                  )}

                  <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                    <span>Modified {formatDistanceToNow(note.updatedAt, { addSuffix: true })}</span>
                    <div className="flex items-center gap-2">
                      {note.attachment ? (
                        <Paperclip className="h-3.5 w-3.5" aria-label="Has attachment" />
                      ) : null}
                      <MoreVertical className="h-3.5 w-3.5" />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="mt-3 divide-y divide-border rounded-xl border border-border bg-card">
              {visibleNotes.map((note) => (
                <div key={note.id} className="flex items-center gap-4 px-4 py-3">
                  <Folder className={cn("h-5 w-5 shrink-0", FOLDER_TONE[note.category]?.icon)} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{note.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {excerptOf(note.body, 90)}
                    </p>
                  </div>
                  {note.attachment && (
                    <a
                      href={note.attachment.dataUrl}
                      download={note.attachment.name}
                      aria-label={`Download ${note.attachment.name}`}
                      title={`Download ${note.attachment.name}`}
                      className="shrink-0 rounded-md p-1 text-primary hover:bg-accent"
                    >
                      <Paperclip className="h-4 w-4" />
                    </a>
                  )}
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatDistanceToNow(note.updatedAt, { addSuffix: true })}
                  </span>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label="Note actions"
                        className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      >
                        <MoreVertical className="h-4 w-4" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        className="text-destructive"
                        onClick={() => void handleDelete(note.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                        Delete note
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <NewNoteModal
        open={newNoteOpen}
        onOpenChange={setNewNoteOpen}
        mode={mode}
        onSignedOut={leaveToLogin}
        onSaved={(note) => setNotes((current) => [note, ...current])}
      />
      <EditProfileModal
        open={profileOpen}
        onOpenChange={setProfileOpen}
        mode={mode}
        onSaved={setProfile}
        onSignedOut={leaveToLogin}
      />
    </div>
  );
}
