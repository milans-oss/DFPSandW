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
- NGOs is the central directory. Select Add for an NGO or centre. Use the pencil or PM field to edit the head, state, vendor, meal model and context. Select an NGO name to open a single centre or expand multiple centres. Use Notes to record visits, feedback, leadership interactions and best practices.
- The eye in Head & contact unlocks the region's contacts with DFP_PASSWORD for two minutes. Click a contact to edit it. Changing tabs or regions hides contacts. Export CSV requires the password again and exports all NGOs in the region with unmasked contact details, centre notes and operating fields. Keep this file private.
- Use the included DFP-Import.csv or the in-app template. One row per centre. Repeat the NGO name, PM, vendor and meal model. Use Raw material or Cooked meal. State on a centre row belongs to the centre. A blank centre sets NGO-level details. Multiple states are supported. Within a region, centre names must be unique. Existing PM, vendor, state and model fields change only when a value is supplied. Existing notes remain. Two-column Centre name, NGO name files still work. Full exports are separate from the import template.
- Anyone with the link can edit or delete shared records. Use Delete NGO or Delete centre in the edit form for one record. Use Delete in the directory to select individual centres, NGOs or the entire region's directory. Type DELETE to confirm. NGO deletion removes associated centres, operations, events and stored head contacts. Prior shared changes can remain in history. Separate vendor feedback and DFP 2.0 records remain. There is no automatic undo.
- Purchase orders starts with the directory. Select the next month due in YYYY-MM format. Unchecked entries turn red on the 10th of that month in India and remain overdue until ticked. Advancing an existing month in the table clears the tick. Dates from older versions show as months.
- Vendors shows directory mappings, plus independent entries. Updating a directory mapping here updates the NGO. Deleting a mapped vendor or Cost ID row removes it from this tracker only. Add it again using the NGO name to restore its place. Feedback stays separate.
- Compliance only lists entered follow-ups. Prior MoU and addendum data stays in storage. Events has its own view.
- Communication creates one row for each current NGO or a single recipient. Type a distinct message title for each campaign. A PM ticks Email, WhatsApp or both after sending outside the app. Either tick counts as communicated. Filter by message, PM and status.
- Use NGO queries & requests to log a question, topic, date, status and response. Reuse topic names for consistent counts.
- Operations, Queries and DFP 2.0 support CSV import with a template per view, password-confirmed export and deletion. Export covers the entire regional tracker. Select all in Delete covers only the displayed rows, including any applied filters or stage. Type DELETE to confirm. Import creates entries. It matches Cost IDs by NGO, campaign recipients by message and NGO, and schools by name and state. Reimporting other logs can create duplicates. Use Yes or No for ticks, YYYY-MM-DD for dates and YYYY-MM for due months. For standalone entries, type the NGO name directly.

## Ask DFP

Add ANTHROPIC_API_KEY to Production on Vercel and redeploy. No key belongs in GitHub. The rest of the app works without Claude. Check that your Anthropic account has access to claude-haiku-5-5. Keep automatic credit reload off if you want to use only prepaid funds.

Anyone with the URL can query shared data. No background Claude runs. Each question sends selected shared excerpts, calculated totals and optionally the preceding exchange to Anthropic. Private People and Personal data and the dedicated head contact fields are excluded. Pattern filtering is imperfect. Keep sensitive details out of shared text and questions. Dashboard runs in the browser without calling Claude. It shows regional totals, outstanding items and visits. Question-specific tables and analysis are model-generated. Check sources before acting on a result. Up to 14 excerpts in Quick or 45 in Analysis are selected by keyword relevance, so a summary may omit records.

The private Blob ledger at dfp/v1/ai-usage.json stores recent cached answers, rate counters and spend. Keep this file across deployments. Identical questions with the same mode, region and data version can reuse the last 25 cached responses within the IST day. Cached answers do not consume Claude credits. Browser identifiers are approximate. Limits are 3 paid requests per minute and 20 per browser per IST day. Shared caps are USD 0.15 per IST day and USD 4.65 over the current and previous 30 IST dates. Reservations include 30,000 input tokens and the mode output ceiling. The app prices normal short prompts at USD 0.10 per million input and USD 0.50 per million output tokens. Verify pricing before changing models. Requests with uncertain billing retain the reservation. This meter excludes other apps and provider charges outside standard token pricing.

## Build

Run npm ci and npm run build. The build fetches and verifies the speech model files. Upload the extracted project contents at the root of the existing repository. Include api/workspace.js. No separate database or API package is needed.

## Map credit

The schematic coverage logo adapts [MapSVG](https://mapsvg.com/maps/india) via @svg-maps/india 2.0.0 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The highlighted areas were recoloured. Small territories use enlarged markers. This is a programme logo, not a boundary reference.
