# DFP West and South

## Access

- **Shared sections** (General notes, NGOs and Reminders for South and West) open with one team password. There are no accounts, Google sign-in or invite lists. Anyone you give the team password to can read, edit and delete shared notes.
- **Private sections** (People in South, People in West, and Personal) need the private password as well. One private password unlocks all three until you select Lock or Sign out.

## First deployment

1. Extract this archive. Create a **private** GitHub repository and upload the extracted contents together, including the api folder. Check that package.json, index.html and vercel.json are at the repository root and api/workspace.js exists. Never upload credentials, node_modules, dist or the ZIP itself.
2. In Vercel choose Add New → Project and import the repository. Select Other as the framework and keep the root at the repository root. Deploy. The setup message is expected until you add the settings. Copy the stable production origin, for example https://your-project.vercel.app. Avoid a preview or individual deployment URL.
3. In Vercel Storage create a **Private Blob** store dedicated to this project. Connect it to Production. Select **Add a read-write token env var to this connection** and keep the default name BLOB_READ_WRITE_TOKEN. Check that the variable exists. This app uses the token for storage access and session signing. Keep Vercel admin and repository write access restricted to trusted operators.
4. Go to Vercel → Project → Settings → Environment Variables. Add these two Production values. Mark both sensitive and never use a PUBLIC prefix.

| Name | Value |
| --- | --- |
| DFP_TEAM_PASSWORD | Shared team passphrase, at least 12 characters. Four random words work well |
| DFP_PASSWORD | Your private passphrase for People and Personal, at least 12 characters, preferably 20 or more. It must differ from the team password |

5. Redeploy from Deployments. Open the stable production URL and enter the team password. Test with dummy notes before entering real contacts. Check that People and Personal ask for the private password.
6. Send the link and the team password to teammates through separate channels. To remove someone, change DFP_TEAM_PASSWORD and redeploy, then share the new password with everyone else. Changing either password signs everyone out. Protect or remove old deployments that still have previous settings. Never give editors access to your Blob store or Vercel project. Anyone with infrastructure access could read stored data.

### Upgrading from the Google sign-in version

Existing notes, private notes and edit history carry over unchanged. In Vercel add DFP_TEAM_PASSWORD, keep DFP_PASSWORD and BLOB_READ_WRITE_TOKEN, and delete GOOGLE_CLIENT_ID, DFP_OWNER_EMAIL and DFP_ALLOWED_EMAILS. Redeploy. You can also delete the Google Cloud OAuth client.

## Working together

- The workspace starts empty. To add centres, select a region → NGOs → Import CSV. Use exactly two columns headed Centre name,NGO name. New pairs are appended. Existing notes are preserved. Click the NGO for founder details.
- A session lasts up to 12 hours in the current tab. Reloading the page asks for the team password again. Use the in-app Refresh button to see team changes. Only submitted changes are saved. Wait for Saved online. The app keeps the private password and drafts in tab memory only. Decline any browser prompt to save the private password.
- Edit history shows the name each person typed when opening the workspace, the time in India and before/after details. Names are self-reported and not verified. Open history from a shared section for team history or an unlocked private section for private history. Each area keeps up to 100 recent saves with a size cap of about 1.75 MB of history, always keeping its latest event. Deleted content may still be in history. This is a review log with no automatic undo.
- Each area has a 1.5 MB data limit. Saves use version checks for the entire shared or private area. Refresh before a long editing session. If another person saves first, copy your unsaved edits, use Refresh, and reapply them. No live co-editing or offline saves.
- Reminders use browser notifications while the site is open and permissions allow. No WhatsApp delivery. Voice uses a browser speech model downloaded on first use. Review transcripts before inserting. The build downloads large speech assets and checks their hashes, so a network failure may require a redeploy.
- To check a build locally use Node 24, npm ci and npm run build. The static output alone cannot open the workspace. Vercel also runs the server function under api. Do not share production secrets with preview builds.
