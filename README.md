# DFP South and West 6.1

## Install without resetting data

1. In the existing Combined workspace, use Download all data and keep the ZIP private. Include private data if you need it. Keep any tab with an unsaved error open and copy out edits before refreshing it. The backup can only contain records already on the server.
2. Upload the contents of this ZIP to the existing repository root. Include api and lib. Keep the same Vercel project, environment variables and Supabase database. Skip all old migration, import and setup steps. No SQL changes are needed.
3. After deployment, reopen the production site on each device. Check one known visit in History and one vendor in Cost IDs. Search for a missing centre before re-entering any visits. The update cannot recover changes that never reached the database.

## City passports

Open Visit log → Map. Tap a shaded state or use the dropdown to zoom in. Select All states to zoom out. The map uses all dates for the current portfolio and region. It shows the fraction of distinct places visited, including places with imported dates. Visit archive retains the period filters and historical reports. City labels come from directory or lookup data. No approximate map pins are invented.

Pick a city, then tap the illustration to create a postcard. The city strip uses the current filters and search. The card counts distinct visited places, visit records, filed reports and completed follow-ups, grouped by visit date. Imported dates count as visits but not reports. Review any filtered totals before sharing. No one is notified automatically. Download the PNG or use the system share menu on supported devices. Captions are optional. Suggest caption uses the existing Claude allowance and sends only the four counts as field data. Type a caption directly for free.

Mumbai, Chennai, Bengaluru, Hyderabad and Jaipur have custom drawings. Other locations use a shared landscape. Motion respects the device reduced-motion preference. Haptics depend on browser support.

## Visit log
 
City has a labelled selector and a City missing option. Centre coverage counts each directory place once. Visits logged and reports due count individual records. With All cities selected, open Visits needing a centre to link a saved NGO visit to its actual centre. Choose Link centre and save the link. This keeps the visit ID, date and report. Leave the visit unlinked when the centre is unknown. No data is automatically reassigned.

 
Choose a city to see its stamps. Swipe across or tap Show all. A dated stamp opens all recorded visits for that centre. An empty pin opens a shortcut to mark a visit. Each stamp displays the most recent visit, even if you add an earlier date later. Only the selected PM, state, city and search matches are shown.


The tab and phone shortcut open a dedicated page. Filter by portfolio, state or city. Search narrows the totals too. Coverage is cumulative. Visited counts distinct centre and state pairs with a team visit. To visit shows places with no recorded visit. NGOs without centres count as one place. An NGO-only visit does not mark every centre visited. History includes repeat visits. Reports due counts visits missing a note, photo or outcome and excludes imported date-only records. The PM filter uses current directory ownership. The visitor appears on each visit.

Choose one date for each batch, select places, then review the full date, visitor and list before saving. A second date needs a separate batch. Use Visited to mark a repeat visit. Open Reports due or History to write or correct a report. Combined can export a password-protected CSV for the active filters across all statuses. It includes visits and uncovered places. Keep the full backup for photos and other data.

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

