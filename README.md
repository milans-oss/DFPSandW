# DFP West and South

## First deployment

1. Extract this archive. Create a **private** GitHub repository and upload the extracted contents together, including the api folder. Check that package.json, index.html and vercel.json are at the repository root and api/workspace.js exists. Never upload credentials, node_modules, dist or the ZIP itself.
2. In Vercel choose Add New → Project and import the repository. Select Other as the framework and keep the root at the repository root. Deploy. The setup message is expected until you add the settings. Copy the stable production origin, for example https://your-project.vercel.app. Avoid a preview or individual deployment URL.
3. In Vercel Storage create a **Private Blob** store dedicated to this project. Connect it to Production. Select **Add a read-write token env var to this connection** and keep the default name BLOB_READ_WRITE_TOKEN. Check that the variable exists. This app uses the token for storage access and session signing. Keep Vercel admin and repository write access restricted to trusted operators.
4. In [Google Cloud](https://console.cloud.google.com/auth/clients) create or select a project. Under Google Auth Platform complete Branding and Audience. Choose Internal if you only use accounts in your own Workspace organisation and the option is available. For External testing add the owner and editors as test users. Choose Clients → Create client → Web application. Add the production origin under Authorized JavaScript origins with https, no path or trailing slash. Create and copy the Client ID. This app does not use the Google client secret.
5. Go to Vercel → Project → Settings → Environment Variables. Add these four Production values. Never use a PUBLIC prefix.

| Name | Value |
| --- | --- |
| GOOGLE_CLIENT_ID | Your web client ID ending in .apps.googleusercontent.com |
| DFP_OWNER_EMAIL | Your primary Google email |
| DFP_ALLOWED_EMAILS | Comma-separated primary emails, for example pm1@example.org,pm2@example.org. Optional for owner-only testing |
| DFP_PASSWORD | A unique random owner passphrase of at least 12 characters, preferably 20 or more. Mark this sensitive |

6. Redeploy from Deployments. Sign in at the stable production URL. Only verified Gmail and Google Workspace identities are accepted. Test with dummy notes and a PM account before entering real contacts. The PM should see General notes, NGOs and Reminders for both regions. Check that People and Personal only appear on your account and ask for your password.
7. Send the stable link to approved teammates yourself. The list does not send invitations. Update DFP_ALLOWED_EMAILS and redeploy when membership changes. Update Google test users if needed. Protect or remove old deployments that still have previous settings. Never give editors access to your Blob store or Vercel project. Anyone with infrastructure access could read stored data. The owner lock is enforced by the application server.

## Working together

- The workspace starts empty. Previous browser-only notes are not migrated. Keep an old copy if you need to transfer anything. To add centres, select a region → NGOs → Import CSV. Use exactly two columns headed Centre name,NGO name. New pairs are appended. Existing notes are preserved. Click the NGO for founder details.
- Sign-in lasts up to 12 hours in the current tab. One password unlocks both regions’ People notes and Personal together until you lock them or sign out. Reloading the page starts a fresh sign-in. Use the in-app Refresh button to see team changes without signing out. Only submitted changes are saved. Wait for Saved online. The app keeps credentials and drafts in tab memory only. Decline any browser password-saving prompt.
- Edit history shows editor email, time in India and before/after details. Open it from a shared section for team history or an unlocked private section for private history. Each area keeps up to 100 recent saves with a size cap of about 1.75 MB of history, always keeping its latest event. Deleted content may still be in history. This is a review log with no automatic undo.
- Each area has a 1.5 MB data limit. Saves use version checks for the entire shared or private area. Refresh before a long editing session. If another person saves first, copy your unsaved edits, use Refresh, and reapply them. No live co-editing or offline saves.
- Reminders use browser notifications while the site is open and permissions allow. No WhatsApp delivery. Voice uses a browser speech model downloaded on first use. Review transcripts before inserting. The build downloads large speech assets and checks their hashes, so a network failure may require a redeploy.
- To check a build locally use Node 24, npm ci and npm run build. The static output alone cannot sign in. Vercel also runs the server function under api. Do not share production secrets with preview builds.
