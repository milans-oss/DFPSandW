# DFP South and West

## Deploy the update

1. Back up the private Blob store. Review existing general notes, NGO and centre text and shared edit history for sensitive information before opening access. Only dedicated founder contact fields are automatically masked.
2. Replace the project source with the contents of this ZIP. Keep the api folder at the project root. Use the existing private Blob store and BLOB_READ_WRITE_TOKEN.
3. Set DFP_PASSWORD to a strong password only you know (minimum 8 characters). DFP_TEAM_PASSWORD is unused and can be removed. Keep secrets in Vercel environment variables.
4. Redeploy to Production and open the main project address. Retire older deployments connected to the same store. Old code can overwrite newer contact data. If Vercel itself prompts for sign-in, check project Deployment Protection separately.
5. Test in a private browser window. Shared notes should open immediately. Check a masked contact, People and Personal before sharing the address.

## Using the directory

- Anyone with the link can view and edit shared material, including NGO names, founders, general notes and qualitative entries. Shared history is also readable. Visitors have no verified identity.
- Each region has its own DFP 2.0 tab. Choose New partnership pipeline or Best school repository. Use New school in either view. Select a school to edit it. The two lists are independent.
- Switch between Schools identified, Schools shortlisted and Visits completed. Edit the stage to move a school. Entering a date marks a visit as scheduled. Completion is manual. Filter by state or search by name and notes. The repository groups schools by state and holds their name and details.
- NGOs has five columns. Select the PM, head, context or pencil to edit an NGO, or select Notes to add an entry including Best practices or Feedback. Existing history remains accessible. Select a single-centre NGO name to open its centre notes. Multi-centre names expand in place.
- Use the PM selector and Filter together. Contact filtering checks presence only. Tap the lock to view or change a head contact. Export prompts for the private password and downloads all NGOs in the region, including unmasked contacts, notes, centres and operational fields, regardless of filters. Keep the CSV private. The export is separate from the import template.
- CSV import accepts Centre name, NGO name, PM name. The PM column is optional. With headers the order can vary. Leave the centre blank for an NGO alone. A nonblank PM updates the assignment even for existing records.
- In Operations, select an NGO row to update its current Cost ID status, supply issues and other issues.
- People and Personal remain password protected. Keep passwords and sensitive details out of all shared fields, including school notes.
- Wait for Saved online before leaving. Refresh any older open tabs after deployment.

## Build

Run npm ci and npm run build. Deploy the full project including api. The build downloads and verifies the speech model files.
