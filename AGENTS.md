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

- All CloudNotes app state (auth session flag, profile, notes) is localStorage-only via `src/lib/cloudnotes.ts`; no backend is wired up. Keys: `cnAuth`, `userName`, `userAvatar`, `userAvatarPreset`, `cloudNotes`.
- Authentication is a mock: any credentials sign in locally, the Azure SSO button links to the App Service Easy Auth endpoint `/.auth/login/aad`, and "Continue as Guest" applies a default guest profile.
- The dashboard lives at `src/routes/index.tsx` and redirects to `/login` when no `cnAuth` flag exists; `/login` redirects back to `/` when already signed in.
- Web fonts are loaded through route `head()` `<link>` tags (Cinzel for the fortress login, Plus Jakarta Sans for the dashboard) — never `@import` them in `src/styles.css`.
- Keep note-attachment validation in a browser-safe helper so upload UI and focused tests share the same file-type and size rules.
