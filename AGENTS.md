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

- The auth flag (`cnAuth`) is localStorage via `src/lib/cloudnotes.ts`. Profiles are kept per sign-in mode (local = original `userName`/`userAvatar`/`userAvatarPreset` keys, guest and each Azure account = suffixed keys); Azure profiles are also synced to Supabase through `/api/profile` (`src/lib/profile-service.ts`), and uploaded photos are downscaled to 256px first (`src/lib/avatar-image.ts`). Notes depend on the session mode: `azure` sessions use the Static Web Apps managed API in `api/` (Supabase, server-side service-role key) through `src/lib/notes-service.ts`; `local` and `guest` sessions keep notes in localStorage (`cloudNotes`). Never import the Supabase client in the browser for notes, and never put the service-role key in a `VITE_` variable.
- Authentication: the login page offers "Sign in with GitHub" (`/.auth/login/github`, open to anyone, works on the Free plan) and Microsoft work/school (`/.auth/login/aad`, personal Microsoft accounts are rejected by the preconfigured provider);  the `azure` flag is only trusted while `/.auth/me` reports a signed-in user. The Knight ID/password form is a mock that signs in as `local` (any credentials), and "Continue as Guest" applies a default guest profile.
- The site is built as a static SPA (`nitro: false`, TanStack Start `spa` mode) into `dist/client`, with `public/staticwebapp.config.json` for routing and API protection. The deploy workflow is `.github/workflows/azure-static-web-apps.yml`; the database schema is in `supabase/migrations/`.
- API rules live in `api/src/lib/notes.js` and must stay in sync with `src/lib/note-attachments.ts` (the API deploys separately and cannot import app code).
- The dashboard lives at `src/routes/index.tsx` and redirects to `/login` when no `cnAuth` flag exists; `/login` redirects back to `/` when already signed in.
- Web fonts are loaded through route `head()` `<link>` tags (Cinzel for the fortress login, Plus Jakarta Sans for the dashboard) — never `@import` them in `src/styles.css`.
- Keep note-attachment validation in a browser-safe helper so upload UI and focused tests share the same file-type and size rules.
