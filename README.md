# DFP South and West

## Deploy the update

1. Back up the private Blob store. Review existing general notes, NGO and centre text and shared edit history for sensitive information before opening access. Only dedicated founder contact fields are automatically masked.
2. Replace the project source with the contents of this ZIP. Keep the api folder at the project root. Use the existing private Blob store and BLOB_READ_WRITE_TOKEN.
3. Set DFP_PASSWORD to a strong password only you know (minimum 8 characters). DFP_TEAM_PASSWORD is unused and can be removed. Keep secrets in Vercel environment variables.
4. Redeploy to Production and open the main project address. Retire older deployments connected to the same store. Old code can overwrite newer contact data. If Vercel itself prompts for sign-in, check project Deployment Protection separately.
5. Open the production domain in a private window. Test South, West and Combined before sharing. Close older tabs and avoid using older deployments with this store.

## 4.3 · Daily use

- On a phone, tap Log and write one sentence or use Voice. Leave the NGO blank to save to regional Notes, or choose an NGO to file the note there. On desktop use Quick log on Priorities.
- Use Log visit for a field visit. Choose a centre if helpful. The date defaults to today. A note and follow-up are optional. Tap Last visited to edit the entry or record what changed. Tap the visit count to see this quarter’s visits, earlier visits, open follow-ups and NGOs still to visit.
- The directory CSV accepts an optional Last visited column in YYYY-MM-DD format. Repeat the same date across centres to import one NGO visit. Imported dates carry no visitor attribution. The full export includes visit history and contact details.
- From Supply → Vendor feedback, choose an NGO only if the feedback concerns that partner. Vendor-wide feedback stays under the vendor.
- Open Story on mobile or Our story on desktop. Filter by area or search for an NGO. Tap the related updates link for the sequence from earliest to latest. Combined shows both regions. The regional feed only shows its own updates.
- The story uses shared saves. It includes short excerpts from notes, visits, completed priorities, schools, vendor feedback, communications and operational milestones. Entries show the saved date unless an activity date is available. It uses recent edit history on first use and keeps up to 1,500 highlights or 640 KB across regions. Original records remain the source of truth. Keep confidential information out of shared text.
- The feed and visit progress use no AI credit. The optional Claude recap can include recent shared story highlights. Private People and Personal entries and dedicated contact fields stay out of the story.

## Notes and Operations

On the phone, tap What happened today? or the bottom Log button. Choose the NGO to link the entry. The note icon on an NGO card preselects it. Tap Add priority when something needs a deadline.

The team view shows visits, closed follow-ups and priorities completed in the last seven days. The visit bar shows unique NGOs visited this quarter. Names on entries show who recorded them. There are no scores or rankings.

New or edited NGO notes, centre notes, visit notes and NGO-linked quick logs can appear in several Operations views. The small buttons below the text show which sections will receive the update. Tap one to exclude it before saving. This uses local text rules for common English and some Hinglish terms. It can miss unfamiliar phrasing or misread the context. Existing notes are left alone until edited.

- Pending addendums, MOUs and similar terms go to Compliance.
- Cost ID and PO mentions are attached to the NGO’s existing Purchase orders row. Only explicit changes in Operations affect the raised checkbox and due month.
- Supplier and PO issues go to Vendor feedback. Rebidding requests go to Rebidding. Review the generated text and status in Operations.
- Editing or removing a source note updates or removes its generated entries. Entries edited directly in Operations become independent so manual work is preserved. The source note stays in the NGO record. Removing a generated entry in Operations leaves the original note intact. Edit the note and deselect the linked topic to prevent it returning on subsequent edits.
- The matching and shared activity view use no additional Claude calls.

## Analysis download

Open Combined → Priorities → Download all data. Re-enter the Combined password. The browser creates an unencrypted ZIP with UTF-8 CSV tables for populated categories and workspace.json containing both regional workspaces, dedicated contact details, story highlights and retained edit history. The first region is South and the second is West. Check the private data option to include People and Personal plus their retained edit history in JSON. Do not share this ZIP publicly. The download excludes credentials, infrastructure logs, AI caches and device-local drafts. It is an analysis export with separate reads for history and private data, so changes made concurrently may appear at slightly different times. It is not an import template.

## Profiles and permissions

- South includes Tanishq and Oviya. West includes Kamran and Ramling. The directory, operations and DFP 2.0 are shared within each region. The Mine and team buttons change whose priorities you see.
- Combined uses DFP_PASSWORD. It includes both regions, People, Personal, goal editing and assignments. Use Personal → Assignments to assign across regions. Only the resulting priority is shared. Private feedback and personal to-dos stay in private storage.
- By default anyone can choose any PM. For identity checks, set a different private value for each of DFP_PIN_TANISHQ, DFP_PIN_OVIYA, DFP_PIN_KAMRAN and DFP_PIN_RAMLING in Vercel and redeploy. Unset profiles stay open. All profiles can ask about both regions’ shared information in Ask DFP.
- The browser remembers the last workspace and PM. An unprotected PM profile reopens automatically. PIN-protected profiles and Combined stay preselected but require credentials after the tab session ends. A session lasts up to 12 hours. Existing DFP_PIN_OVIA works as a fallback for DFP_PIN_OVIYA. Select the profile in the top right to sign out or switch. Always sign out of Combined before handing over a device.
- PMs can add and edit their own priorities. They can mark assigned priorities complete but cannot reassign them, change management deadlines, edit a teammate’s work or set a goal. Dates use India time. Earlier general notes are available under Priorities → Notes in either region. Old query records stay in storage. The queries tab was removed.

## Recap and quick entry

Priorities opens with a short Claude recap when there is activity. Each default view gets a fresh recap on the first visit after three India calendar days. It looks at the previous three complete days, today and upcoming priorities. There is no scheduled job or outgoing message. Six writing styles rotate by week. An open item can appear in red. Save image exports a PNG.

The browser remembers which recap each profile has seen. Replay recap opens the saved version. Switching to a team or another PM gives a View recap option. The server reuses each audience’s recap across devices for three days even if the records change. The regular shared AI limits apply. If Claude or credits are unavailable, Priorities still works. A PM recap uses priorities, field visits, the region goal and recent shared highlights for that PM. A team recap can also include shared notes, visits, events, compliance and vendor feedback.

Start typing in Priorities. Draft text survives navigation within the tab. Enter adds on desktop and Shift+Enter inserts a line break. On phones, tap Add. In edit forms, Ctrl+Enter or Command+Enter saves.

In Operations, select several NGOs when adding a Cost ID update, vendor mapping, rebidding request, compliance follow-up, event or communication. Search by name, state or PM. Select matches keeps earlier selections. Use the typed name option for a standalone NGO. For Cost IDs, Keep current preserves each tick and a blank month preserves each due month. To start a new cycle in bulk, choose No and the new month. Directly changing a single row’s month still resets its tick. On phones, More contains file and delete actions.

## Using the directory

- Regional profiles see the shared directory and edit history for their region.
- Each region has its own DFP 2.0 tab. Choose New partnership pipeline or Best school repository. Use New school in either view. Select a school to edit it. The two lists are independent.
- Switch between Schools identified, Schools shortlisted and Visits completed. Edit the stage to move a school. Entering a date marks a visit as scheduled. Completion is manual. Filter by state or search by name and notes. The repository groups schools by state and holds their name and details.
- NGOs is the central directory. Select Add for an NGO or centre. Use the pencil or PM field to edit the head, state, vendor, meal model and context. Select an NGO name to open a single centre or expand multiple centres. Use Notes to record visits, feedback, leadership interactions and best practices.
- In Combined, the eye in Head & contact unlocks the region's contacts with DFP_PASSWORD for two minutes. Click a contact to edit it. Changing tabs or regions hides contacts. Export CSV requires the password again and exports all NGOs in the region with unmasked contact details, centre notes and operating fields. Keep this file private.
- Use the included DFP-Import.csv or the in-app template. One row per centre. Repeat the NGO name, PM, vendor and meal model. Use Raw material or Cooked meal. State on a centre row belongs to the centre. A blank centre sets NGO-level details. Multiple states are supported. Within a region, centre names must be unique. Existing PM, vendor, state and model fields change only when a value is supplied. Existing notes remain. Two-column Centre name, NGO name files still work. Full exports are separate from the import template.
- PMs can edit and delete directory records for their region. Use Delete NGO or Delete centre in the edit form for one record. Use Delete in the directory to select individual centres, NGOs or the entire region's directory. Type DELETE to confirm. NGO deletion removes associated centres, operations, events and stored head contacts. Prior shared changes can remain in history. Separate vendor feedback and DFP 2.0 records remain. There is no automatic undo.
- Purchase orders starts with the directory. Select the next month due in YYYY-MM format. Unchecked entries turn red on the 10th of that month in India and remain overdue until ticked. Advancing an existing month in the table clears the tick. Dates from older versions show as months.
- Vendors shows directory mappings, plus independent entries. Updating a directory mapping here updates the NGO. Deleting a mapped vendor or Cost ID row removes it from this tracker only. Add it again using the NGO name to restore its place. Feedback stays separate.
- Compliance only lists entered follow-ups. Prior MoU and addendum data stays in storage. Events has its own view.
- Communication creates one row for each current NGO or a single recipient. Type a distinct message title for each campaign. A PM ticks Email, WhatsApp or both after sending outside the app. Either tick counts as communicated. Filter by message, PM and status.
- Operations and DFP 2.0 support CSV import with a template per view, password-confirmed export and deletion. Export covers the entire regional tracker. Select all in Delete covers only the displayed rows, including any applied filters or stage. Type DELETE to confirm. Import creates entries. It matches Cost IDs by NGO, campaign recipients by message and NGO, and schools by name and state. Reimporting other logs can create duplicates. Use Yes or No for ticks, YYYY-MM-DD for dates and YYYY-MM for due months. For standalone entries, type the NGO name directly.

## Ask DFP

Add ANTHROPIC_API_KEY to Production on Vercel and redeploy. No key belongs in GitHub. The rest of the app works without Claude. Check that your Anthropic account has access to claude-haiku-5-5. Keep automatic credit reload off if you want to use only prepaid funds.

Any signed-in profile can query both regions. Recaps use Claude when Priorities opens and a recap is due. Each question sends selected shared excerpts, calculated totals and optionally the preceding exchange to Anthropic. Private People and Personal data and the dedicated head contact fields are excluded. Pattern filtering is imperfect. Keep sensitive details out of shared text and questions. Dashboard calculates totals without calling Claude. It shows regional totals, outstanding items and visits. Question-specific tables and analysis are model-generated. Check sources before acting on a result. Up to 14 excerpts in Quick or 45 in Analysis are selected by keyword relevance, so a summary may omit records.

The private Blob ledger at dfp/v1/ai-usage.json stores recent cached answers, rate counters and spend. Keep this file across deployments. Identical questions with the same mode, region and data version can reuse the last 25 cached responses within the IST day. Cached answers do not consume Claude credits. Browser identifiers are approximate. Limits are 3 paid requests per minute and 20 per browser per IST day. Shared caps are USD 0.15 per IST day and USD 4.65 over the current and previous 30 IST dates. Reservations include 30,000 input tokens and the mode output ceiling. The app prices normal short prompts at USD 0.10 per million input and USD 0.50 per million output tokens. Verify pricing before changing models. Requests with uncertain billing retain the reservation. This meter excludes other apps and provider charges outside standard token pricing.

## Build

Run npm ci and npm run build. The build fetches and verifies the speech model files. Upload the extracted project contents at the root of the existing repository. Include api/workspace.js. No separate database or API package is needed.

## Map credit

The schematic coverage logo adapts [MapSVG](https://mapsvg.com/maps/india) via @svg-maps/india 2.0.0 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The highlighted areas were recoloured. Small territories use enlarged markers. This is a programme logo, not a boundary reference.
