# Cloudnotes Profile Haven

Add an Authentication view and a Profile Image Editor to the CloudNotes project. 

Scope of changes:

1. Authentication View (/login):

   - Centered card matching our design theme.

   - Form fields: Username/ID and Password with a "Sign In" button.

   - Social SSO button: "Sign in with Azure" (links to /.auth/login/aad).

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
        └── /.auth/login/aad ──────┘  Static Web Apps sign-in identifies the user for every API call
```

The browser never receives a Supabase key. The `/api` functions hold the service-role key as a Static Web Apps application setting and scope every query to the signed-in user.

| Sign-in | Where notes live |
| --- | --- |
| **Sign in with Azure** | Notes, attachments and your profile (name + photo) in Supabase, through `/api`; private per user and synced across devices |
| Knight ID + password (mock) / Continue as Guest | This browser's localStorage only |

### Set it up

1. **Supabase** – run both files in `supabase/migrations/` in the SQL editor, in order: `20261113090000_cloudnotes_api.sql` (the `cn_notes` table and the private `note-attachments` bucket) and `20261114070000_cloudnotes_profiles.sql` (the `cn_profiles` table, so your name and photo follow your account). Row-level security is on with no public access. Then copy the project URL and the `service_role` key from *Project Settings → API*.
2. **Azure** – create a Static Web App (deployment source: *Other*), and copy its deployment token into a GitHub repository secret named `AZURE_STATIC_WEB_APPS_API_TOKEN`.
3. **App settings** – in the Static Web App, open *Settings → Environment variables* and add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. Never give these a `VITE_` prefix; that would publish them in the browser bundle.
4. **Deploy** – push to `main`. `.github/workflows/azure-static-web-apps.yml` runs the tests, builds the site into `dist/client`, and uploads it together with `api/`.
5. **Check** – open `https://<your-app>.azurestaticapps.net/api/health`; it should return `{"ok":true,"supabaseConfigured":true,"database":"ok","storage":"ok","profiles":"ok"}`.

### Run it locally with the API

Install [Azure Functions Core Tools](https://learn.microsoft.com/azure/azure-functions/functions-run-local), copy `api/local.settings.example.json` to `api/local.settings.json` and fill in your Supabase values, then:

```sh
npx @azure/static-web-apps-cli start http://localhost:<vite-port> --run "bun run dev" --api-location api
```

Open the URL the SWA CLI prints (not the Vite one). Its emulated "Sign in with Azure" page gives you a real session for testing the API.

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
