# Cloudnotes Profile Haven

Add an Authentication view and a Profile Image Editor to the CloudNotes project. 

Scope of changes:

1. Authentication View (/login):

   - Centered card matching our design theme.

   - Two tabs: **Sign In** and **Register**. Accounts are a unique ID (username or email) plus a password, stored in Supabase. No Microsoft, GitHub or other third-party sign-in.

   - Secondary button: "Continue as Guest" which bypasses login and sets a default profile.

   - Toggle state between Login View and Dashboard View.

2. Profile Settings Modal:

   - Clicking the user profile pill in the sidebar opens an "Edit Profile" modal.

   - Allows the user to:

     a) Upload a custom profile photo (read file as base64 and save to localStorage under "userAvatar").

     b) Choose from 4 preset avatar icons (Knight, Scholar, Wizard, Scribe).

     c) Edit their display name (saved to localStorage under "userName").

   - Includes "Save Changes" and "Cancel" buttons.

Do not alter the note creation logic or notes grid. Keep all state changes local using localStorage.

## Azure Static Web Apps + Supabase

```
Browser (static SPA)  ──►  /api/* (Azure Functions, managed by Static Web Apps)  ──►  Supabase
        │                          ▲
        └── X-CN-Session token ────┘  CloudNotes accounts (cn_users / cn_sessions) identify the user for every API call
```

The browser never receives a Supabase key. The `/api` functions hold the service-role key as a Static Web Apps application setting and scope every query to the signed-in account. Passwords are stored only as salted scrypt hashes, and session tokens only as SHA-256 hashes.

| Sign-in | Where notes live |
| --- | --- |
| **Registered account** (unique ID or email + password) | Notes, attachments and your profile (name + photo) in Supabase, through `/api`; private per user and synced across devices |
| Continue as Guest | This browser's localStorage only |

### Set it up

1. **Supabase** – run the files in `supabase/migrations/` in the SQL editor, in order: `20261113090000_cloudnotes_api.sql` (the `cn_notes` table and the private `note-attachments` bucket) and `20261114070000_cloudnotes_profiles.sql` (the `cn_profiles` table, so your name and photo follow your account) and `20261115090000_cloudnotes_accounts.sql` (the `cn_users` and `cn_sessions` tables for registration and sign-in) and `20261115120000_cloudnotes_folders_trash.sql` (custom folders, favorites and the trash). Row-level security is on with no public access. Then copy the project URL and the `service_role` key from *Project Settings → API*. Then run `20261115120000_cloudnotes_folders_trash.sql` (custom folders, favorites, trash) and `20261116060000_cloudnotes_bigger_attachments.sql` (attachments up to 10 MB for account notes; local and guest notes stay at 2 MB because the browser only has about 5 MB of storage). Finally `20261116110000_cloudnotes_delete_builtin_folders.sql` (lets people delete the built-in folders too). Last, `20261203070000_cloudnotes_reminders.sql` (deadline reminders on notes). Reminder alerts appear while CloudNotes is open in a browser tab; each note also has an “Add to calendar” button for alerts when it is closed.
2. **Azure** – create a Static Web App (deployment source: *Other*), and copy its deployment token into a GitHub repository secret named `AZURE_STATIC_WEB_APPS_API_TOKEN`.
3. **App settings** – in the Static Web App, open *Settings → Environment variables* and add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Never give these a `VITE_` prefix; that would publish them in the browser bundle.
4. **Deploy** – push to `main`. `.github/workflows/azure-static-web-apps.yml` runs the tests, builds the site into `dist/client`, and uploads it together with `api/`.
5. **Check** – open `https://<your-app>.azurestaticapps.net/api/health`; it should return `{"ok":true,"supabaseConfigured":true,"database":"ok","storage":"ok","profiles":"ok","accounts":"ok","folders":"ok"}`.

### Run it locally with the API

Install [Azure Functions Core Tools](https://learn.microsoft.com/azure/azure-functions/functions-run-local), copy `api/local.settings.example.json` to `api/local.settings.json` and fill in your Supabase values, then:

```sh
npx @azure/static-web-apps-cli start http://localhost:<vite-port> --run "bun run dev" --api-location api
```

Open the URL the SWA CLI prints (not the Vite one). Register on the login page to test the API.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/e047ae43-64c9-4215-acd0-9388bd3db40b).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Hosting somewhere other than Azure (for example ByteXL Nimbus)

`nimbus/server.mjs` is a small dependency-free Node server. It serves the built site (`dist/client`) and forwards every `/api/*` request to the CloudNotes API that runs on Azure, so accounts, notes and reminders keep working from the other address.

```bash
npm install
npm run build
PORT=3000 node nimbus/server.mjs      # UPSTREAM=<azure site url> to point at a different API
```

