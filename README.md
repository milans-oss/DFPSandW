# DFP South and West

## Deploy the update

1. Back up the private Blob store. Review existing general notes, NGO and centre text and shared edit history for sensitive information before opening access. Only dedicated founder contact fields are automatically masked.
2. Replace the project source with the contents of this ZIP. Keep the api folder at the project root. Use the existing private Blob store and BLOB_READ_WRITE_TOKEN.
3. Set DFP_PASSWORD to a strong password only you know (minimum 8 characters). DFP_TEAM_PASSWORD is unused and can be removed. Keep secrets in Vercel environment variables.
4. Redeploy to Production and open the main project address. Retire older deployments connected to the same store. Old code can overwrite newer contact data. If Vercel itself prompts for sign-in, check project Deployment Protection separately.
5. Test in a private browser window. Shared notes should open immediately. Check a masked contact, People and Personal before sharing the address.

## Using the directory

- Anyone with the link can view and edit shared material, including NGO names, founders, general notes and qualitative entries. Shared history is also readable. Visitors have no verified identity.
- Select NGOs in either region. Add an NGO, then select the locked contact button to enter a phone number or email. The password is required for each reveal and each regional export. The contact dialog closes on hiding the tab or after two minutes. Downloaded CSVs contain unmasked data. Keep them private.
- Select an NGO name to see multiple centres or open a single centre directly. Select a field for the entry form and history. Notes, feedback and actionables can be recorded separately for the NGO and each centre.
- Import CSV accepts Centre name,NGO name in that order. Headers are optional. Leave the first cell blank for an NGO without a centre. Matching ignores case and extra spaces. Import adds new rows and skips existing pairs. Add contacts separately.
- Existing founder phone fields are read privately and moved to server-managed records on the next shared save. Shared edit history excludes those values. Existing regional reminders are retained in storage without tabs, suggestions or notifications. Linked open tasks remain visible as legacy actionables.
- People and Personal share a private unlock for this tab for up to 12 hours. Use Lock when finished. Personal to-dos remain available.
- Wait for Saved online before leaving. Voice transcription requires a first-use model download of about 65 MB.

## Build

Run npm ci and npm run build. The build fetches and verifies the existing speech assets and writes dist. Deploy the full project including api, since static hosting alone cannot provide the workspace API.
