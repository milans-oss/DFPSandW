# DFP South and West 6.7

Visit log → Edit cities lets you select centres across cities within the current PM and state filters. Type or choose a destination city. Use Missing city to fill blanks. This updates the shared directory, including every vendor assignment for a centre. City labels do not move geographic pins.
## Install without resetting data

1. In the existing Combined workspace, use Download all data and keep the ZIP private. Include private data if you need it. Keep any tab with an unsaved error open and copy out edits before refreshing it. The backup can only contain records already on the server.
2. Upload the contents of this ZIP to the existing repository root. Include api and lib. Keep the same Vercel project, environment variables and Supabase database. Skip all old migration, import and setup steps. No SQL changes are needed.
3. After deployment, reopen the production site on each device. Check one known visit in History and one vendor in Cost IDs. Search for a missing centre before re-entering any visits. The update cannot recover changes that never reached the database.

## Planner

In Visit log, select Planner and a city. Tap the centre name or calendar icon to open its month inline. Choose a date to save. Use the same-date shortcut on other rows. Tap a scheduled date to change it or remove it. Undo applies to the most recent change in this view. A centre and state pair has one shared plan. View calendar shows plans for the current filters. Tap a dotted date to see its stops. The arrows and swipe change months.

Dates use India time. A plan never counts towards coverage. On or after the planned day, use Mark visited to review the date and confirm an actual visit. Recording a visit on the matching date clears that plan. If the actual date differs, reschedule first or remove the old plan. Check Saved online before leaving. The Coverage worksheet includes Planned date.

## Visit reports

Head & organisation is shared by every centre of an NGO. The name and password-protected contact use the directory fields. In Combined, unlock the contact with the Combined password and use Save contact separately. Keep phone numbers and emails out of free text. Drafts stay in this tab until you save the report. Google Drive links are visible to workspace users. Keep the folder restricted to authorised viewers. No database migration is needed.
Open a completed visit to read it. Edit report changes the source notes. Polish with Claude requests a separate draft using the saved notes. This uses the existing server key and shared budget. The server masks standard email and phone patterns before sending. Avoid confidential or identifying information in notes. No photos, contact fields, or other records are sent with this request. Up to 6,000 characters of notes are supported. Review and edit the draft before choosing Use draft. Original notes stay accessible. Editing the source text clears the previous rewrite. Excel includes both in Visit history. Without Claude the reading and editing views still work.

## City passports

Open Visit log → Map. Tap a shaded state or use the dropdown to zoom in. Select All states to zoom out. The map uses all dates for the current portfolio and region. It shows the fraction of distinct places visited, including places with imported dates. Visit archive retains the period filters and historical reports. City labels come from directory or lookup data. No approximate map pins are invented.

Pick a city, then tap the illustration to create a postcard. The city strip uses the current filters and search. The card counts distinct visited places, visit records, filed reports and completed follow-ups, grouped by visit date. Imported dates count as visits but not reports. Review any filtered totals before sharing. No one is notified automatically. Download the PNG or use the system share menu on supported devices. Captions are optional. Suggest caption uses the existing Claude allowance and sends only the four counts as field data. Type a caption directly for free.

Mumbai, Chennai, Bengaluru, Hyderabad and Jaipur have custom drawings. Other locations use a shared landscape. Motion respects the device reduced-motion preference. Haptics depend on browser support.

## Visit log
 
Each centre appears once. Yet to visit means no linked visit. Report pending means at least one visit lacks a note, photo or follow-up outcome, including imported dates. Tap to open the most recent unfinished report. Report completed means all linked visits have reports. Coverage adds the pending and completed centre counts. History shows all visit dates, including repeat visits.

A saved visit with no centre name or ID counts towards coverage if its NGO has just one compatible directory place. This is calculated for display without changing the saved visit. Older NGO-level entries without a unique centre stay in History and the Visit history worksheet. They do not add to centre coverage. To update one, open History, edit the existing visit and select the correct centre. For NGOs with multiple centres, select the centre in the visit form or supply the centre name on each CSV row with a date. Repeated vendor rows for the same centre and date create a single visit. Use City missing to find records without a city.

Choose a city to see its stamps. Swipe across or tap Show all. A dated stamp opens all recorded visits for that centre. An empty pin opens a shortcut to mark a visit. Each stamp displays the most recent visit, even if you add an earlier date later. Only the selected PM, state, city and search matches are shown.


The tab and phone shortcut open a dedicated page. Filter by portfolio, state or city. Search narrows the totals too. Coverage is cumulative. Coverage counts distinct centre and state pairs. NGOs without centres count as one place. The PM filter uses current directory ownership. The visitor appears on each visit.

Choose one date for each batch, select places, then review the full date, visitor and list before saving. A second date needs a separate batch. Use Visit again to mark a repeat visit. Open Report pending or History to write or correct a report. Use Excel / CSV in the Visit log with the Combined password. Excel creates a Coverage sheet for all matching places and a Visit history sheet for all matching visits across statuses. Clear search and choose All PMs, All states and All cities to include the whole workspace. CSV remains available. Downloaded files are not encrypted and may contain sensitive notes. Keep them private. Keep the full backup for photos and other data.

## Cost IDs

Operations → Supply → Cost IDs shows one row per directory NGO and vendor. Multiple centres sharing a vendor use one row. Old single-vendor values carry over. Where the previous NGO-level status was ambiguous, check the original value shown next to each vendor and confirm the correct status independently. Do not assume all of an NGO’s vendors were covered. Vendor matching uses names. Renaming a vendor may need review.

Choose Monthly, Quarterly or Other multi-month and a due month. The checkbox refers to the displayed cycle. For raised entries with a due month, Next cycle starts a new pending cycle after confirmation. Quarterly suggests three months ahead. Set a custom month for other frequencies. Pending non-monthly entries appear under Due soon and on Priorities from the first day of the preceding month. Monthly entries appear in the due month. Pending entries become overdue on the 10th. Reminders are in-app only. CSV import uses one vendor per NGO row. Bulk updates apply to all visible assignments for the selected NGOs.

## Save incident findings

A missing animation target could be an empty string. The green tick attempted to read its screen position after the database write had succeeded. The resulting error reached the save queue, which treated it as a failed write and stopped subsequent submissions. Version 5.8 checks the target and isolates animation failures. An actual failed write displays Unsaved and Retry. Keep the tab open and retry before leaving. Concurrent independent visit edits to the same NGO can merge. Conflicting changes to the same entry still require review.

Version 5.7 could silently replace an invalid date with today, and selected rows kept the date from the original tap. The new batch has one reviewed date. Changing a due month no longer clears a Cost ID tick. The old single status per NGO could not reflect multiple vendors.

These findings come from a local test database. No production history was inspected.

## Location data

The optional City field in Edit centre takes precedence. Otherwise the app tries to refresh city labels from the public DFP Centres 2026 My Maps KML on opening the picker. The server caches successful responses for six hours. If the feed is unavailable or a label cannot be matched, the bundled location index covers 251 of 277 distinct normalized centre and state combinations in the 5.4 regional files. Unmatched entries remain searchable by name and state. No personal contact details, addresses or precise coordinates are bundled in this index. The lookup keys are for matching only and do not provide confidentiality.

Map adapted from MapSVG via @svg-maps/india, https://mapsvg.com/maps/india, CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ . Regions recoloured to show directory coverage.

