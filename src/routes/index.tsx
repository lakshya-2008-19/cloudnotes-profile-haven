import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Bell,
  Bookmark,
  Cloud,
  FileText,
  Folder,
  LayoutGrid,
  List,
  Menu,
  MoreVertical,
  Paperclip,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import {
  applyAccountSession,
  clearAuth,
  excerptOf,
  fetchAccount,
  getAuth,
  getProfile,
  NOTE_CATEGORIES,
  signOut,
  type AuthMode,
  type Note,
  type Profile,
} from "@/lib/cloudnotes";
import { folderTone, listFolders, sameFolder } from "@/lib/folders";
import {
  createFolder,
  FALLBACK_FOLDER,
  deleteFolder,
  loadFolderState,
  loadNotes,
  NotesApiError,
  removeNote,
  updateNote,
  usesCloudNotes,
} from "@/lib/notes-service";
import { syncProfileOnLoad } from "@/lib/profile-service";
import { AppSidebar, type Section } from "@/components/AppSidebar";
import { EditProfileModal } from "@/components/EditProfileModal";
import { NewFolderDialog } from "@/components/NewFolderDialog";
import { NotebookOpening } from "@/components/NotebookOpening";
import { NewNoteModal } from "@/components/NewNoteModal";
import { isImageAttachment } from "@/lib/note-attachments";
import { NoteViewDialog } from "@/components/NoteViewDialog";
import {
  askForNotifications,
  dueState,
  formatDue,
  notesWithDeadline,
  notificationPermission,
  reminderMessage,
  showSystemNotification,
  takeDueReminders,
} from "@/lib/reminders";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
        href: "https://fonts.googleapis.com/css2?family=Caveat:wght@600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap",
      },
    ],
  }),
  component: Dashboard,
});

const RECENT_DAYS = 7;
const RECENT_MS = RECENT_DAYS * 24 * 60 * 60 * 1000;

const SECTION_TITLES: Record<Section, string> = {
  all: "All Notes",
  favorites: "Favorites",
  categories: "Categories",
  recent: "Recent Notes",
  reminders: "Reminders",
  trash: "Trash",
};

const EMPTY_MESSAGES: Record<Section, string> = {
  all: "No notes match this view yet. Create your first one with “New Note”.",
  favorites: "No favorites yet. Tap the bookmark on a note to keep it here.",
  categories: "No notes in any folder yet. Create one with “New Note”.",
  recent: `Nothing changed in the last ${RECENT_DAYS} days.`,
  reminders: "No deadlines yet. Open a note and set a reminder, or add a deadline when you create one.",
  trash: "The trash is empty. Deleted notes wait here until you remove them for good.",
};

function Dashboard() {
  const navigate = useNavigate();
  const [hydrated, setHydrated] = useState(false);
  const [folderToDelete, setFolderToDelete] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile>({
    name: "Guest Wanderer",
    avatar: "",
    preset: "knight",
  });
  const [notes, setNotes] = useState<Note[]>([]);
  const [customFolders, setCustomFolders] = useState<string[]>([]);
  const [hiddenFolders, setHiddenFolders] = useState<string[]>([]);
  const [mode, setMode] = useState<AuthMode | undefined>();
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [section, setSection] = useState<Section>("all");
  const [activeFolder, setActiveFolder] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [permission, setPermission] = useState<ReturnType<typeof notificationPermission>>("unsupported");
  const [newNoteOpen, setNewNoteOpen] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const leaveToLogin = useCallback(() => {
    clearAuth();
    void navigate({ to: "/login", replace: true });
  }, [navigate]);

  const reloadNotes = useCallback(
    async (authMode: AuthMode) => {
      setLoadError("");
      try {
        const [loadedNotes, loadedFolders] = await Promise.all([
          loadNotes(authMode),
          // Custom folders are a bonus: if they cannot load, the notes still open.
          loadFolderState(authMode).catch((error: unknown) => {
            if (error instanceof NotesApiError && error.isSignedOut) throw error;
            return { folders: [] as string[], hidden: [] as string[] };
          }),
        ]);
        setNotes(loadedNotes);
        setCustomFolders(loadedFolders.folders);
        setHiddenFolders(loadedFolders.hidden);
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
      // An "account" flag is only trusted while the API still accepts the session token.
      if (auth.mode === "account") {
        const account = await fetchAccount();
        if (!account) {
          if (!cancelled) leaveToLogin();
          return;
        }
        // Keep the profile tied to the account that is actually signed in.
        if (auth.userId !== account.userId) {
          applyAccountSession(account);
          auth = getAuth() ?? auth;
        }
      }
      if (cancelled) return;
      setProfile(getProfile());
      setMode(auth.mode);
      // Accounts keep their name and photo in the cloud; load them in the background.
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

  const liveNotes = useMemo(() => notes.filter((n) => !n.deletedAt), [notes]);
  const trashedNotes = useMemo(() => notes.filter((n) => n.deletedAt), [notes]);

  const folders = useMemo(
    () =>
      listFolders(
        NOTE_CATEGORIES.filter((folder) => !hiddenFolders.includes(folder)),
        customFolders,
        notes.map((n) => n.category),
      ),
    [customFolders, hiddenFolders, notes],
  );

  const folderCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const note of liveNotes) counts[note.category] = (counts[note.category] ?? 0) + 1;
    return counts;
  }, [liveNotes]);

  const sectionCounts = useMemo(() => {
    const cutoff = Date.now() - RECENT_MS;
    return {
      all: liveNotes.length,
      favorites: liveNotes.filter((n) => n.favorite).length,
      recent: liveNotes.filter((n) => n.updatedAt >= cutoff).length,
      reminders: notesWithDeadline(liveNotes).length,
      trash: trashedNotes.length,
    };
  }, [liveNotes, trashedNotes]);

  const inTrash = section === "trash" && !activeFolder;

  const visibleNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    let pool: Note[];
    if (activeFolder) {
      pool = liveNotes.filter((n) => sameFolder(n.category, activeFolder));
    } else if (section === "trash") {
      pool = trashedNotes;
    } else if (section === "favorites") {
      pool = liveNotes.filter((n) => n.favorite);
    } else if (section === "reminders") {
      pool = notesWithDeadline(liveNotes);
    } else if (section === "recent") {
      const cutoff = Date.now() - RECENT_MS;
      pool = liveNotes.filter((n) => n.updatedAt >= cutoff);
    } else {
      pool = liveNotes;
    }
    const matching = q
      ? pool.filter(
          (n) =>
            n.title.toLowerCase().includes(q) ||
            n.body.toLowerCase().includes(q) ||
            n.category.toLowerCase().includes(q) ||
            n.tags.some((t) => t.toLowerCase().includes(q)),
        )
      : pool;
    const key = (n: Note) => (inTrash ? (n.deletedAt ?? 0) : n.updatedAt);
    if (section === "reminders" && !activeFolder) {
      return [...matching].sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0));
    }
    return [...matching].sort((a, b) => key(b) - key(a));
  }, [liveNotes, trashedNotes, search, section, activeFolder, inTrash]);

  // Categories view: the visible notes grouped under their folder.
  const groupedNotes = useMemo(() => {
    if (section !== "categories" || activeFolder) return [];
    return folders
      .map((folder) => ({
        folder,
        notes: visibleNotes.filter((n) => sameFolder(n.category, folder)),
      }))
      .filter((group) => group.notes.length > 0);
  }, [section, activeFolder, folders, visibleNotes]);

  function selectSection(next: Section) {
    setMenuOpen(false);
    setSection(next);
    setActiveFolder(null);
    setSearch("");
  }

  function selectFolder(folder: string | null) {
    setMenuOpen(false);
    setSection("all");
    setActiveFolder(folder);
  }

  /** Run an API action, signing out on an ended session and toasting any other failure. */
  async function attempt<T>(
    action: () => Promise<T>,
    fallback: string,
  ): Promise<{ ok: true; value: T } | { ok: false }> {
    try {
      return { ok: true, value: await action() };
    } catch (error) {
      if (error instanceof NotesApiError && error.isSignedOut) leaveToLogin();
      else toast.error(error instanceof Error ? error.message : fallback);
      return { ok: false };
    }
  }

  function replaceNote(updated: Note) {
    setNotes((current) => current.map((n) => (n.id === updated.id ? updated : n)));
  }

  async function toggleFavorite(note: Note) {
    const result = await attempt(
      () => updateNote(mode, note.id, { favorite: !note.favorite }),
      "The note could not be updated.",
    );
    if (result.ok) {
      const updated = result.value;
      replaceNote(updated);
      toast(updated.favorite ? "Added to Favorites" : "Removed from Favorites");
    }
  }

  async function moveToTrash(note: Note) {
    const result = await attempt(
      () => updateNote(mode, note.id, { trashed: true }),
      "The note could not be moved to the trash.",
    );
    if (result.ok) {
      const updated = result.value;
      replaceNote(updated);
      toast("Moved to Trash", {
        action: {
          label: "Undo",
          onClick: () => void restoreNote(updated, false),
        },
      });
    }
  }

  async function restoreNote(note: Note, announce = true) {
    const result = await attempt(
      () => updateNote(mode, note.id, { trashed: false }),
      "The note could not be restored.",
    );
    if (result.ok) {
      replaceNote(result.value);
      if (announce) toast("Note restored");
    }
  }

  async function deleteForever(note: Note) {
    const result = await attempt(
      () => removeNote(mode, note.id),
      "The note could not be deleted.",
    );
    if (result.ok) setNotes((current) => current.filter((n) => n.id !== note.id));
  }

  async function emptyTrash() {
    const ids = trashedNotes.map((n) => n.id);
    const failed: string[] = [];
    for (const id of ids) {
      try {
        await removeNote(mode, id);
      } catch (error) {
        if (error instanceof NotesApiError && error.isSignedOut) {
          leaveToLogin();
          return;
        }
        failed.push(id);
      }
    }
    setNotes((current) => current.filter((n) => !ids.includes(n.id) || failed.includes(n.id)));
    if (failed.length > 0) toast.error("Some notes could not be deleted. Try again.");
    else toast("Trash emptied");
  }

  async function handleCreateFolder(name: string) {
    try {
      const created = await createFolder(mode, name);
      if (NOTE_CATEGORIES.some((folder) => folder === created)) {
        setHiddenFolders((current) => current.filter((f) => f !== created)); // a deleted built-in is back
      } else {
        setCustomFolders((current) => [...current, created]);
      }
      selectFolder(created);
      toast(`Folder “${created}” created`);
    } catch (error) {
      if (error instanceof NotesApiError && error.isSignedOut) {
        leaveToLogin();
        return;
      }
      throw error;
    }
  }

  // Every folder can be deleted except General Study, where a deleted folder's notes go.
  const isRemovable = (folder: string) => folder !== FALLBACK_FOLDER;

  async function removeFolder(folder: string) {
    const result = await attempt(
      () => deleteFolder(mode, folder),
      "The folder could not be deleted.",
    );
    if (!result.ok) return;
    setCustomFolders((current) => current.filter((f) => f !== folder));
    if (NOTE_CATEGORIES.some((f) => f === folder)) {
      setHiddenFolders((current) => (current.includes(folder) ? current : [...current, folder]));
    }
    if (activeFolder === folder) selectFolder(null);
    if (result.value > 0 && mode) await reloadNotes(mode);
    toast(
      result.value > 0
        ? `Folder “${folder}” deleted. ${result.value} ${result.value === 1 ? "note" : "notes"} moved to ${FALLBACK_FOLDER}.`
        : `Folder “${folder}” deleted`,
    );
  }

  const notesInFolder = (folder: string) => notes.filter((n) => n.category === folder).length;

  const viewingNote = useMemo(
    () => notes.find((n) => n.id === viewingId) ?? null,
    [notes, viewingId],
  );

  useEffect(() => setPermission(notificationPermission()), []);

  // While CloudNotes is open, check for due reminders every 30 seconds.
  useEffect(() => {
    if (!hydrated) return;
    function check() {
      for (const note of takeDueReminders(notes)) {
        const open = () => setViewingId(note.id);
        const shown = showSystemNotification(note, open);
        toast(reminderMessage(note), {
          duration: shown ? 8000 : 30000,
          action: { label: "Open", onClick: open },
        });
      }
    }
    check();
    const timer = window.setInterval(check, 30000);
    return () => window.clearInterval(timer);
  }, [notes, hydrated]);

  if (!hydrated) {
    return <div className="dashboard-notebook min-h-screen" />;
  }

  function renderDueBadge(note: Note) {
    if (typeof note.dueAt !== "number" || note.deletedAt) return null;
    const state = dueState(note.dueAt);
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold",
          state === "overdue" && "border-red-300 bg-red-50 text-red-700",
          state === "soon" && "border-amber-300 bg-amber-50 text-amber-800",
          state === "later" && "border-blue-200 bg-blue-50 text-blue-700",
        )}
      >
        <Bell className="h-3 w-3" />
        {state === "overdue" ? "Overdue · " : "Due "}
        {formatDue(note.dueAt)}
      </span>
    );
  }

  const title = activeFolder ?? SECTION_TITLES[section];
  const showFolderCards = !activeFolder && (section === "all" || section === "categories");

  function renderActions(note: Note) {
    return (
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
          {note.deletedAt ? (
            <>
              <DropdownMenuItem onClick={() => void restoreNote(note)}>
                <RotateCcw className="h-4 w-4" />
                Restore
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-destructive"
                onClick={() => void deleteForever(note)}
              >
                <Trash2 className="h-4 w-4" />
                Delete forever
              </DropdownMenuItem>
            </>
          ) : (
            <>
              <DropdownMenuItem onClick={() => void toggleFavorite(note)}>
                <Bookmark className="h-4 w-4" />
                {note.favorite ? "Remove from Favorites" : "Add to Favorites"}
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-destructive"
                onClick={() => void moveToTrash(note)}
              >
                <Trash2 className="h-4 w-4" />
                Move to Trash
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  function renderBookmark(note: Note) {
    if (note.deletedAt) return null;
    return (
      <button
        type="button"
        aria-label={note.favorite ? "Remove from Favorites" : "Add to Favorites"}
        aria-pressed={Boolean(note.favorite)}
        onClick={() => void toggleFavorite(note)}
        className={cn(
          "rounded-md p-1 transition-colors hover:bg-accent",
          note.favorite ? "text-folder-amber" : "text-muted-foreground hover:text-foreground",
        )}
      >
        <Bookmark className={cn("h-4 w-4", note.favorite && "fill-current")} />
      </button>
    );
  }

  function renderCard(note: Note) {
    return (
      <article
        key={note.id}
        onClick={(event) => {
          // Buttons, links and menus inside the card keep their own behaviour.
          if ((event.target as HTMLElement).closest("button, a, [role='menu'], [role='menuitem']")) return;
          setViewingId(note.id);
        }}
        className={cn(
          "note-card relative flex cursor-pointer flex-col rounded-xl border border-border bg-card p-4 shadow-sm transition-shadow hover:shadow-md",
          note.deletedAt && "opacity-80",
        )}
      >
        <div className="absolute right-3 top-3 flex items-center gap-1">
          {renderBookmark(note)}
          {renderActions(note)}
        </div>

        <span className="inline-flex items-center gap-1 self-start rounded-full bg-folder-green/10 px-2 py-0.5 text-[11px] font-semibold text-folder-green">
          <Cloud className="h-3 w-3" />
          {usesCloudNotes(mode) ? "Saved to your account ✓" : "Saved on this device"}
        </span>

        <h3 className="mt-2 pr-16 text-lg font-bold leading-snug">
          <button
            type="button"
            onClick={() => setViewingId(note.id)}
            className="break-words text-left hover:underline focus-visible:underline"
          >
            {note.title}
          </button>
        </h3>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold",
              folderTone(note.category).chip,
            )}
          >
            <Folder className="h-3 w-3" />
            {note.category}
          </span>
          {note.tags[0] && (
            <span className="inline-flex rounded-md bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
              #{note.tags[0]}
            </span>
          )}
          {renderDueBadge(note)}
        </div>
        <p className="mt-2 line-clamp-3 break-words text-sm text-muted-foreground">{excerptOf(note.body)}</p>
        {note.body.length > 120 && (
          <button
            type="button"
            onClick={() => setViewingId(note.id)}
            className="mt-1 self-start text-xs font-semibold text-primary hover:underline"
          >
            Read full note
          </button>
        )}

        {note.attachment && !note.deletedAt && isImageAttachment(note.attachment.name) && (
          <button
            type="button"
            onClick={() => setViewingId(note.id)}
            aria-label={`Open ${note.title} with picture`}
            className="mt-3 block overflow-hidden rounded-lg border border-border"
          >
            <img
              src={note.attachment.dataUrl}
              alt={note.attachment.name}
              loading="lazy"
              className="h-36 w-full object-cover"
            />
          </button>
        )}

        {note.attachment && !note.deletedAt && (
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
          <span>
            {note.deletedAt
              ? `Deleted ${formatDistanceToNow(note.deletedAt, { addSuffix: true })}`
              : `Modified ${formatDistanceToNow(note.updatedAt, { addSuffix: true })}`}
          </span>
          {note.attachment ? (
            <Paperclip className="h-3.5 w-3.5" aria-label="Has attachment" />
          ) : null}
        </div>
      </article>
    );
  }

  function renderRow(note: Note) {
    return (
      <div
        key={note.id}
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("button, a, [role='menu'], [role='menuitem']")) return;
          setViewingId(note.id);
        }}
        className="flex cursor-pointer items-center gap-4 px-4 py-3"
      >
        <Folder className={cn("h-5 w-5 shrink-0", folderTone(note.category).icon)} />
        <button
          type="button"
          onClick={() => setViewingId(note.id)}
          className="min-w-0 flex-1 text-left"
        >
          <p className="truncate font-semibold">{note.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {note.category} · {excerptOf(note.body, 90)}
          </p>
        </button>
        {renderDueBadge(note)}
        {note.attachment && !note.deletedAt && (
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
          {formatDistanceToNow(note.deletedAt ?? note.updatedAt, { addSuffix: true })}
        </span>
        {renderBookmark(note)}
        {renderActions(note)}
      </div>
    );
  }

  function renderNotes(list: Note[]) {
    return view === "grid" ? (
      <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {list.map(renderCard)}
      </div>
    ) : (
      <div className="mt-3 divide-y divide-border rounded-xl border border-border bg-card">
        {list.map(renderRow)}
      </div>
    );
  }

  return (
    <div className="dashboard-notebook relative isolate flex min-h-screen">
      <div className="notebook-bg" aria-hidden="true" />
      <NotebookOpening name={profile.name} />
      <AppSidebar
        profile={profile}
        sectionCounts={sectionCounts}
        folders={folders}
        folderCounts={folderCounts}
        isRemovable={isRemovable}
        section={section}
        activeFolder={activeFolder}
        onSelectSection={selectSection}
        onSelectFolder={selectFolder}
        onNewFolder={() => {
          setMenuOpen(false);
          setNewFolderOpen(true);
        }}
        onRemoveFolder={setFolderToDelete}
        onOpenProfile={() => {
          setMenuOpen(false);
          setProfileOpen(true);
        }}
        mode={mode}
        onSignOut={() => signOut(mode)}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
      />
      {menuOpen && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setMenuOpen(false)}
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
        />
      )}

      <AlertDialog
        open={folderToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setFolderToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete folder “{folderToDelete}”?</AlertDialogTitle>
            <AlertDialogDescription>
              {folderToDelete && notesInFolder(folderToDelete) > 0
                ? `Its ${notesInFolder(folderToDelete)} ${notesInFolder(folderToDelete) === 1 ? "note is" : "notes are"} not deleted. ${notesInFolder(folderToDelete) === 1 ? "It moves" : "They move"} to ${FALLBACK_FOLDER}.`
                : "The folder is empty, so no notes are affected."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (folderToDelete) void removeFolder(folderToDelete);
                setFolderToDelete(null);
              }}
            >
              Delete folder
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <main className="min-w-0 flex-1 px-4 py-4 md:px-8 md:py-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
              className="rounded-lg border border-border bg-card p-2 shadow-sm md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">My Study Notes</h1>
              <p className="mt-1 truncate text-sm text-muted-foreground">Dashboard / {title}</p>
            </div>
          </div>
          <div className="flex w-full flex-wrap items-center gap-3 md:w-auto md:flex-nowrap">
            <div className="relative w-full md:w-72">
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
        {showFolderCards && (
          <section className="mt-6">
            <h2 className="text-xl font-bold">Subject Folders</h2>
            <div className="-mx-4 mt-3 flex scroll-pl-4 snap-x gap-3 overflow-x-auto px-4 pb-3 pt-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:gap-4 md:overflow-visible md:px-0 md:pb-0 md:pt-0 [&::-webkit-scrollbar]:hidden">
              {folders.map((folder) => (
                <button
                  key={folder}
                  type="button"
                  onClick={() => selectFolder(folder)}
                  className="flex min-w-48 shrink-0 snap-start items-center gap-3 rounded-xl border border-border bg-card px-4 py-3.5 text-left transition-shadow hover:shadow-md md:min-w-56"
                >
                  <Folder className={cn("h-6 w-6", folderTone(folder).icon)} />
                  <span className="font-semibold">{folder}</span>
                  <span className="ml-auto text-xs text-muted-foreground">
                    {folderCounts[folder] ?? 0} {(folderCounts[folder] ?? 0) === 1 ? "note" : "notes"}
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setNewFolderOpen(true)}
                className="flex min-w-32 shrink-0 snap-start items-center justify-center rounded-xl border-2 border-dashed border-border px-4 py-3.5 text-sm font-semibold text-muted-foreground transition-colors hover:border-primary hover:text-primary"
              >
                Add New
              </button>
            </div>
          </section>
        )}

        {/* Notes */}
        <section className="mt-6 pb-10">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-bold">
              {activeFolder || section === "all" ? (activeFolder ?? "Recent Notes") : title}
            </h2>
            {inTrash && trashedNotes.length > 0 && (
              <Button variant="outline" size="sm" onClick={() => void emptyTrash()}>
                <Trash2 className="h-4 w-4" />
                Empty Trash
              </Button>
            )}
          </div>
          {inTrash && trashedNotes.length > 0 && (
            <p className="mt-1 text-sm text-muted-foreground">
              Restore a note to bring it back, or delete it forever.
            </p>
          )}

          {section === "reminders" && !activeFolder && permission === "default" && (
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Allow notifications so CloudNotes can alert you before a deadline.
              <Button
                size="sm"
                onClick={() => void askForNotifications().then(() => setPermission(notificationPermission()))}
              >
                Turn on notifications
              </Button>
            </div>
          )}
          {section === "reminders" && !activeFolder && permission === "denied" && (
            <p className="mt-3 rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
              Browser notifications are blocked, so reminders will show inside CloudNotes only. You can allow them in your browser's site settings.
            </p>
          )}

          {visibleNotes.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
              {search.trim()
                ? "No notes match your search."
                : activeFolder
                  ? "This folder is empty. Add a note with “New Note”."
                  : EMPTY_MESSAGES[section]}
            </p>
          ) : section === "categories" && !activeFolder ? (
            groupedNotes.map((group) => (
              <div key={group.folder} className="mt-5">
                <h3 className="flex items-center gap-2 text-base font-bold">
                  <Folder className={cn("h-5 w-5", folderTone(group.folder).icon)} />
                  {group.folder}
                  <span className="text-xs font-medium text-muted-foreground">
                    {group.notes.length}
                  </span>
                </h3>
                {renderNotes(group.notes)}
              </div>
            ))
          ) : (
            renderNotes(visibleNotes)
          )}
        </section>
      </main>

      <NewNoteModal
        open={newNoteOpen}
        onOpenChange={setNewNoteOpen}
        mode={mode}
        folders={folders}
        defaultFolder={activeFolder}
        onSignedOut={leaveToLogin}
        onSaved={(note) => setNotes((current) => [note, ...current])}
      />
      <NoteViewDialog
        note={viewingNote}
        mode={mode}
        onClose={() => setViewingId(null)}
        onChanged={(updated) =>
          setNotes((current) => current.map((n) => (n.id === updated.id ? updated : n)))
        }
        onSignedOut={leaveToLogin}
      />
      <NewFolderDialog
        open={newFolderOpen}
        onOpenChange={setNewFolderOpen}
        existing={folders}
        onCreate={handleCreateFolder}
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
