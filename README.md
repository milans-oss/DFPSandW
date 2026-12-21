# DFP South and West

## 5.7 · Cumulative visit coverage

Replace the project files at the repository root with the contents of this ZIP. Keep the current environment and Supabase data. No SQL, CSV import or new key is needed.

Open Visit. PMs start with their portfolio. Combined starts with the team and can choose who visited. Select a city, search or browse. Set Visited on, tap each place for that day, then change the date and tap the next group. Selected rows retain their dates. Tap again to deselect. Press Mark visited before closing. For a second visit to the same place on another day, save the first batch first. The Report button opens the full form immediately.

Visited counts distinct directory places visited by anyone on the team across all dates. To visit shows the remaining places in the filtered portfolio, without implying a deadline. Each centre and state pairing counts once regardless of vendor. An NGO without centres counts as one place. An older NGO-only visit cannot establish coverage of individual centres. The NGO summary also uses all dates. Repeat visits update the latest date without increasing the count of distinct places.

Reports due includes individual visits across all dates by the selected visitor with no note, photo or outcome. Imported last-visited dates are excluded. Tap a row, enter notes and save to update that visit. The directory uses city and state matches, without GPS tracking or verified pin positions.

## 5.5 · Field visits

Upload the contents of this ZIP to the repository root, including api/locations.js. Keep existing environment variables and database. No SQL, CSV reimport, Google API key or device location access is needed.

Open Visit. Tap a highlighted state, pick a city or search by place, NGO or centre. The shortcuts show up to four cities and their matching entry counts. Choose a centre to prefill the visit report. Use Change place to return. The map is for state selection. City labels refer to the recorded locality, so nearby towns may be separate.

The optional City field in Edit centre takes precedence. Otherwise the app tries to refresh city labels from the public DFP Centres 2026 My Maps KML on opening the picker. The server caches successful responses for six hours. If the feed is unavailable or a label cannot be matched, the bundled location index covers 251 of 277 distinct normalized centre and state combinations in the 5.4 regional files. Unmatched entries remain searchable by name and state. No personal contact details, addresses or precise coordinates are bundled in this index. The lookup keys are for matching only and do not provide confidentiality.

Map adapted from MapSVG via @svg-maps/india, https://mapsvg.com/maps/india, CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ . Regions recoloured to show directory coverage.

## 5.4 · Centre assignments and Subgrant

Replace the existing 5.3 project files at the repository root, including api/ and lib/. Retain your current environment variables and database. No SQL or database reset is required. The deployment ZIP contains application code only. Keep your regional data CSVs out of GitHub.

After deployment, open the region, then NGOs, More on mobile, Import CSV. Check the preview before importing. Each row describes a centre assignment. One NGO can have several centres, and each centre can have several combinations of PM, state, vendor and meal model. Supported models are Raw material, Cooked meal and Subgrant. Leave unknown dates blank. Dates use YYYY-MM-DD. Centre names are matched within the region ignoring capitalisation and repeated spaces. A centre assigned to a different NGO is flagged for review.

Include all current combinations for a centre in the same file. Repeated identical rows collapse to one combination. For a single existing assignment, supplied values update it. For multiple existing combinations a single incoming row retains the other combinations. A batch of multiple rows for a centre supplies its replacement set. Use Edit centre to remove individual assignments. Missing centres are retained. Existing notes and visit records stay attached.

Tap the NGO name to see each centre and assignment. Choose a centre, Edit centre, then Another assignment to add one manually. Directory filters match values on the same assignment. Cost IDs stay at NGO level. Supply groups each vendor and meal model under the NGO with the relevant centres. The full directory export has one row per assignment. The analysis archive includes centre_assignments.csv.
## 5.3 · Context and notes

Tap Context or Notes in the NGO directory to open both together. Context holds the background. New note starts empty each time and adds a dated entry. Either field can be saved independently. Edit NGO also has a small optional note field. The NGO name opens history with shortcuts to Context & notes and Visit. The existing Notes shortcut still opens General notes.

NGO context, dated notes and visit reports can suggest links to Operations, including supplier requests. Tap a suggested chip to exclude it before saving. The voice button in the combined editor targets the new note. Notes and visits can include one optional compressed photo each. Only upload non-sensitive photos approved for sharing with anyone who can open the region.

Upgrade from 5.1 or 5.2 by replacing the files in the repository root, including api/ and lib/. Keep the same Vercel environment and Supabase project. No migration or SQL changes are needed.
## 5.2 · Quick log and mobile interactions

Upgrading from 5.1? Extract this ZIP. Copy its contents into the existing repository root, including api/ and lib/. Keep the current Vercel project, environment variables and Supabase database. No new setup query, reset or migration is needed. Check the production URL after deployment.

Open Notes and type an NGO or centre name with an update. Check the suggested chips before sending. Tap to correct the NGO, interaction, feedback type or Operations links. If names overlap, choose the intended NGO. General only keeps a note outside NGO history. Matching uses local rules and adds no Claude calls. Supplier requests appear under vendor feedback. Edit the original note to correct linked entries.

Tap an NGO name for dated partnership history. The last three NGOs are remembered for this viewer and region on this device. Save a field visit with a known state to highlight it on the map. Choose a priority shortcut or enter a custom date and time in IST. After 5 pm, Today defaults to an untimed deadline.

Photos are optional. Notes can include one compressed image, stored with the shared region. Anyone with regional access can view it. Only upload approved non-sensitive photos without identifiable children. Use sparingly as they increase regional sync size. The full JSON export includes photos. CSV indicates their presence. Keep high-resolution originals separately.

Motion respects reduced-motion preferences. Vibration, keyboard resizing and gestures depend on the browser and device. Regular tap controls remain available.
## 5.1 · Priority deadlines

Priority forms now accept an optional time alongside the due date. Times are India Standard Time (IST). Untimed deadlines remain due through the end of the selected day; no date means no overdue status. Pending priorities automatically move into the understated Overdue section when their deadline arrives, including on an already-open priorities screen (checked every 15 seconds and when returning to the tab). Marking an item complete removes it from Overdue. Combined can set and edit assignment deadlines; PMs can set their own priorities and complete assigned ones, but cannot change assignment deadlines. Deadline changes are included in the database and full analysis export. Ask DFP evidence includes times and overdue status without extra scheduled AI requests. No push notification or background alert is sent. Existing dates and all Supabase data are preserved. Deploy the updated source files to the same Vercel project with the existing environment variables; no SQL setup or data migration is needed.

## 5.0 · Move to Supabase

This release changes the storage backend without changing daily workflows. A dedicated Supabase project on the Free plan is sufficient for an initial trial. Keep the original private Blob store intact as a rollback reference until the transfer is verified.

### 1. Set up the database

1. Open your Supabase project → SQL Editor → New query.
2. Open the included DFP-Supabase-Setup.sql, copy the whole file, paste it into the editor and click Run. The last result should be "DFP database ready. Migration is performed from Combined in DFP." The script is safe to rerun. No user data is overwritten.
3. In the project Connect dialog copy the Project URL (HTTPS, ending in .supabase.co). Under Project Settings → API Keys, create/copy a secret key beginning sb_secret_. Do not use a publishable key, and never paste a secret into chat, SQL, or GitHub. Leave the Data API enabled. No DATABASE_URL is needed.

### 2. Prepare the cutover

1. Ask the team to stop editing and using Ask DFP during the move. Close all older tabs and allow pending requests to finish.
2. Before updating, save a private backup from the current Combined → Download all data, including People and Personal. Also back up the three original private Blob files if present: dfp/v1/shared.json, dfp/v1/private.json, and dfp/v1/ai-usage.json. The latter includes the spend ledger. Do not delete any Blob file.
3. In the existing Vercel project → Environment Variables, add SUPABASE_URL and SUPABASE_SECRET_KEY for Production. Keep BLOB_READ_WRITE_TOKEN, DFP_PASSWORD, ANTHROPIC_API_KEY and any DFP_PIN_* settings unchanged. Do not prefix the secret with NEXT_PUBLIC_. The existing password protects Combined. The new backend uses the database secret to sign sessions, so everyone must select their profile again.
4. Extract the release ZIP locally. Upload its contents, not the enclosing folder, to the root of the existing GitHub repository in the main branch. Make sure the top-level api/workspace.js and lib/database.js are both present. Keep the Vercel Root Directory at the same source root. Commit, let Vercel build and deploy to Production; promote if staged. Open the primary production domain, not a generated preview URL.

### 3. Copy the old data

1. Open the updated production site in a private window. Select Combined, enter your existing password.
2. The first Combined login previews the old Blob counts and asks for confirmation. Compare NGO, centre, note, visit, private note and edit-history totals with your backup. If the shared Blob is missing, cancel unless it genuinely never contained any records. Do not select START EMPTY to work around an error.
3. Confirm. The migration copies both regions, private scope and AI ledger in a single database transaction, then verifies all copied rows. It does not call Claude. If the source changes after preview, migration is refused. The copied database cannot be overwritten by rerunning migration. All other profiles are blocked until the copy succeeds.
4. Verify the displayed data and storage panel, unlock a known head contact, check People and Personal, and make a small test note; reload. Ask DFP usage should not reset. In SQL Editor you can verify that three scopes exist using the read-only query:
   select d.scope, d.revision, count(r.record_key) as stored_records from dfp5_private.documents d left join dfp5_private.records r on r.scope=d.scope group by d.scope,d.revision order by d.scope;
5. After verification, use only the current production address. Retire/disable access to older deployments with the old Blob storage credentials. Old deployments are not live backups and writes to them will not be synchronized. Keep the old Blob files securely. Once migration is confirmed, BLOB_READ_WRITE_TOKEN is no longer used by the new app; you can disconnect it on future deployments without deleting data. Removing an environment variable does not revoke tokens already present in earlier deployments.

### Storage design and limits

Data is now split into records with PostgreSQL transactions, atomic version checks and record-level changes. Existing notes, visits and data inside an NGO record stay together in that row. The old 1.5 MB-per-scope cap is removed. Large responses are transferred in pages, and normal saves upload changes only; a very large single edit/import over ~4 MB still needs smaller batches. Initial and changed workspace reads still reconstruct full authorized regional data in memory, and AI searches use bounded excerpts. Very large archives may need further query/index work. Edit history remains bounded to recent 100 events (older audit entries may be pruned by the existing size policy); primary notes and visits are not pruned. Combined → Storage reports approximate serialized data size, not provider disk usage.

Free Supabase allows 500 MB database size and can pause inactive projects. Monitor actual database size and egress in the Supabase dashboard. Free projects do not have automatic daily backups: use regular Combined exports for analysis and Supabase CLI database dumps for restorable backups. Keep credentials and backups private. Verify the Vercel plan is appropriate for organizational use; its Hobby plan is for personal/non-commercial use. The new code does not require paid upgrades.

## 4.6 · Daily use

- Tap Notes to type or dictate a regional update and press the arrow to save. The most recent 12 notes appear here. Use All notes for older entries and editing. Combined can choose the region.
- Tap Visit, select an NGO, then choose whether to record, type or use optional prompts. Choose a centre if helpful. The date defaults to today. A note and follow-up are optional. Tap Last visited to edit the entry or record what changed. Tap the visit count to see this quarter’s visits, earlier visits, open follow-ups and NGOs still to visit.
- The directory CSV accepts an optional Last visited column in YYYY-MM-DD format. Repeat the same date across centres to import one NGO visit. Imported dates carry no visitor attribution. The full export includes visit history and contact details.
- From Supply → Vendor feedback, choose an NGO only if the feedback concerns that partner. Vendor-wide feedback stays under the vendor.
- Greetings use India time. Morning begins at 5 am, afternoon at noon, evening at 5 pm and night at 9 pm. Combined greets the team. Team ideas are available under regional Notes. Legacy goals are kept in exports and excluded from new recaps.
- Today includes overdue priorities. The daily bar counts work completed today and open priorities due by today. Later this week covers upcoming priorities through Sunday. Open NGOs to see visit progress.
- Tap the map logo or NGOs → Map to explore recorded visits by state and period. Visits with no clear state appear under State missing. Edit a visit to set its state. Reduced-motion preferences disable animated feedback. Haptics depend on browser and device support.

## Notes and Operations

Tap the note icon on an NGO card to write a linked note. Tap Add priority when something needs a deadline.

The team view shows visits, closed follow-ups and priorities completed in the last seven days. The visit bar shows unique NGOs visited this quarter. Names on entries show who recorded them. There are no scores or rankings.

New or edited NGO notes, centre notes and visit notes can appear in several Operations views. The small buttons below the text show which sections will receive the update. Tap one to exclude it before saving. This uses local text rules for common English and some Hinglish terms. It can miss unfamiliar phrasing or misread the context. Existing notes are left alone until edited.

- Pending addendums, MOUs and similar terms go to Compliance.
- Cost ID and PO mentions are attached to the NGO’s existing Purchase orders row. Only explicit changes in Operations affect the raised checkbox and due month.
- Supplier and PO issues go to Vendor feedback. Rebidding requests go to Rebidding. Review the generated text and status in Operations.
- Editing or removing a source note updates or removes its generated entries. Entries edited directly in Operations become independent so manual work is preserved. The source note stays in the NGO record. Removing a generated entry in Operations leaves the original note intact. Edit the note and deselect the linked topic to prevent it returning on subsequent edits.
- The matching and shared activity view use no additional Claude calls.

## Storage and voice

Combined → Priorities → Storage shows approximate size of saved records and retained edit history for each workspace. Monitor actual database disk and egress in Supabase. There is no 1.5 MB application cap.

Field notes accepts clips up to 10 minutes each. Only record with permission. Tap Record field notes, record or upload audio, then Transcribe. Check names and dates, insert text and save the visit. Repeat with another clip to append more. Keep the tab open while transcribing. The initial speech model download is about 65 MB. No audio is archived. The previous derived activity feed is retired and disappears from storage on the next shared save. Source records remain.

## Analysis download

Open Combined → Priorities → Download all data. Re-enter the Combined password. The browser creates an unencrypted ZIP with UTF-8 CSV tables for populated categories and workspace.json containing both regional workspaces, dedicated contact details and retained edit history. The first region is South and the second is West. Check the private data option to include People and Personal plus their retained edit history in JSON. Do not share this ZIP publicly. The download excludes credentials, infrastructure logs, AI caches and device-local drafts. It is an analysis export with separate reads for history and private data, so changes made concurrently may appear at slightly different times. It is not an import template.

## Profiles and permissions

- South includes Tanishq and Oviya. West includes Kamran and Ramling. The directory, operations and DFP 2.0 are shared within each region. The Mine and team buttons change whose priorities you see.
- Combined uses DFP_PASSWORD. It includes both regions, People, Personal and assignments. Use Personal → Assignments to assign across regions. Only the resulting priority is shared. Private feedback and personal to-dos stay in private storage.
- By default anyone can choose any PM. For identity checks, set a different private value for each of DFP_PIN_TANISHQ, DFP_PIN_OVIYA, DFP_PIN_KAMRAN and DFP_PIN_RAMLING in Vercel and redeploy. Unset profiles stay open. All profiles can ask about both regions’ shared information in Ask DFP.
- The browser remembers the last workspace and PM. An unprotected PM profile reopens automatically. PIN-protected profiles and Combined stay preselected but require credentials after the tab session ends. A session lasts up to 12 hours. Existing DFP_PIN_OVIA works as a fallback for DFP_PIN_OVIYA. Select the profile in the top right to sign out or switch. Always sign out of Combined before handing over a device.
- PMs can add and edit their own priorities. They can mark assigned priorities complete but cannot reassign them, change management deadlines, edit a teammate’s work. Dates use India time. Earlier general notes are available under Priorities → Notes in either region. Old query records stay in storage. The queries tab was removed.

## Recap and quick entry

Priorities opens with a short Claude recap when there is activity. Each default view gets a fresh recap on the first visit after three India calendar days. It looks at the previous three complete days, today and upcoming priorities. There is no scheduled job or outgoing message. Six writing styles rotate by week. An open item can appear in red. Save image exports a PNG.

The browser remembers which recap each profile has seen. Replay recap opens the saved version. Switching to a team or another PM gives a View recap option. The server reuses each audience’s recap across devices for three days even if the records change. The regular shared AI limits apply. If Claude or credits are unavailable, Priorities still works. A PM recap uses priorities, field visits, recent shared highlights for that PM. A team recap can also include shared notes, visits, events, compliance and vendor feedback.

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

The private PostgreSQL AI ledger stores recent cached answers, rate counters and spend. Its previous Blob contents are copied during migration. Keep this database across deployments. Identical questions with the same mode, region and data version can reuse the last 25 cached responses within the IST day. Cached answers do not consume Claude credits. Browser identifiers are approximate. Limits are 3 paid requests per minute and 20 per browser per IST day. Shared caps are USD 0.15 per IST day and USD 4.65 over the current and previous 30 IST dates. Reservations include 30,000 input tokens and the mode output ceiling. The app prices normal short prompts at USD 0.10 per million input and USD 0.50 per million output tokens. Verify pricing before changing models. Requests with uncertain billing retain the reservation. This meter excludes other apps and provider charges outside standard token pricing.

## Build

Run npm ci and npm run build. The build fetches and verifies the speech model files. Upload the extracted project contents at the root of the existing repository. Include api/workspace.js. Complete the Supabase setup above first. The package includes the database adapter in lib/database.js; it uses the server-side Data API and requires no additional npm dependency.

## Map credit

The schematic coverage logo adapts [MapSVG](https://mapsvg.com/maps/india) via @svg-maps/india 2.0.0 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The highlighted areas were recoloured. Small territories use enlarged markers. This is a programme logo, not a boundary reference.
