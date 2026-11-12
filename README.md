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
