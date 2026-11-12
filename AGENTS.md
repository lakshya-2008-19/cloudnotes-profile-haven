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

- Signed-in CloudNotes users store notes and profiles in Lovable Cloud; guest notes and profiles remain browser-local. Existing local-storage keys are retained for guest mode and transition compatibility.
- Account authentication uses normalized usernames and passwords with synthetic internal email addresses; password recovery by email is unavailable, and guest mode does not create a cloud account.
- The dashboard lives at `src/routes/index.tsx` and redirects to `/login` when no `cnAuth` flag exists; `/login` redirects back to `/` when already signed in.
- Web fonts are loaded through route `head()` `<link>` tags (Cinzel for the fortress login, Plus Jakarta Sans for the dashboard) — never `@import` them in `src/styles.css`.
- Keep note-attachment validation in a browser-safe helper so upload UI and focused tests share the same file-type and size rules.
- Keep signed-in data behind per-user row-level security and private file storage; guests use only browser-local state so their content is not shared across accounts.
