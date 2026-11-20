<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

# CloudNotes

- The auth flag (`cnAuth`) is localStorage via `src/lib/cloudnotes.ts`. Profiles are kept per sign-in mode (local = original `userName`/`userAvatar`/`userAvatarPreset` keys, guest and each account = suffixed keys); account profiles are also synced to Supabase through `/api/profile` (`src/lib/profile-service.ts`), and uploaded photos are downscaled to 256px first (`src/lib/avatar-image.ts`). Notes depend on the session mode: `account` sessions use the Static Web Apps managed API in `api/` (Supabase, server-side service-role key) through `src/lib/notes-service.ts`; `local` and `guest` sessions keep notes in localStorage (`cloudNotes`). Never import the Supabase client in the browser for notes, and never put the service-role key in a `VITE_` variable.
- Authentication: CloudNotes has its own accounts (unique ID or email + password) in Supabase (`cn_users`, `cn_sessions`; logic in `api/src/lib/accounts.js`, routes in `api/src/functions/auth.js`, browser side in `src/lib/account-service.ts`). Passwords are scrypt-hashed; sign-in returns a random token kept in localStorage (`cnSession`) and sent as the `X-CN-Session` header (SWA built-in auth, cookies and Authorization are deliberately not used). `protectedHandler` derives the owner id from that token. There is no Microsoft/GitHub sign-in and `/.auth/*` is blocked in `staticwebapp.config.json`. The `account` flag is only trusted while `/api/auth/me` accepts the token. "Continue as Guest" applies a default guest profile and keeps notes in localStorage.
- Dashboard sections (All, Favorites, Categories, Recent, Trash) and custom folders: notes carry `favorite` and `deletedAt` (soft delete = Trash; "Delete forever" and Empty Trash call DELETE). `category` is any folder name (rules in `src/lib/folders.ts` and `normalizeFolderName` in `api/src/lib/notes.js`, keep in sync); an account's own folders live in `cn_folders` (`/api/folders`), guest/local ones in localStorage (`cloudNoteFolders`). Editing a note is not supported yet; favoriting/trashing does not change its modified time.
- The site is built as a static SPA (`nitro: false`, TanStack Start `spa` mode) into `dist/client`, with `public/staticwebapp.config.json` for routing and API protection. The deploy workflow is `.github/workflows/azure-static-web-apps.yml`; the database schema is in `supabase/migrations/`.
- API rules live in `api/src/lib/notes.js` and must stay in sync with `src/lib/note-attachments.ts` (the API deploys separately and cannot import app code). Folders: every folder can be deleted except General Study (deleted folders' notes move there); a deleted built-in folder is stored as a `hidden` row in `cn_folders` (account) or `cloudNoteHiddenFolders` (local). Attachment limit: 10 MB for account notes (API + Supabase bucket), 2 MB for local/guest notes (localStorage).
- The dashboard lives at `src/routes/index.tsx` and wears the school-notebook theme (`.dashboard-notebook` / `.notebook-bg` in `src/styles.css`: ruled paper, legal-pad sidebar, handwritten headings, taped `.note-card`s; dialogs stay light because they render in a portal) and redirects to `/login` when no `cnAuth` flag exists; `/login` redirects back to `/` when already signed in.
- Web fonts are loaded through route `head()` `<link>` tags (Plus Jakarta Sans for the body and Caveat for the handwritten headings on the login and dashboard) — never `@import` them in `src/styles.css`.
- Keep note-attachment validation in a browser-safe helper so upload UI and focused tests share the same file-type and size rules.
