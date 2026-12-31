# Construction Project Management (Android)

An offline-first Android app for running a construction project from bid to handover: **schedule, Gantt chart, manpower, equipment, cash flow and payments**, plus the BoQ, supplier bills, labour, client payment certificates and site diary.

It started as a copy of the [CashBook](https://github.com/nhahmed040/CashBook---Balance-Expense-) app. The cash-book tabs (Entries, Reports, books) were removed from the screens and replaced by the schedule module, which follows the contractor's schedule workbook (Man Power, Equipment, Cash Flow, Cash Flow Summary).

## Easy sharing (2.112.0)

Sharing is one small window (`web/share.js`, the same file in CallaaBook, Construction PM and TruckBook), opened with 👥 from the thing itself.

- People on the list: one tap on **Share**. A person asked by email gets it by itself after accepting (kept in the sign-in settings as `wishes`, only while the app runs on this device).
- **Invite links:** `https://nhahmed040.github.io/CallaaBook/join.html#<app>/<code>/<name>` (page: `web/join.html` in the CallaaBook repo). The page opens `constructionpm://join/...`; `JoinActivity` hands it to the app, which asks before joining. The code stays after the `#`, so no server sees it.
- **Install button of that page:** the release `latest-apk`, renewed by `build-apk.yml` on every push to `main`. Do not rename the tag or the APK.
- Codes still work: the Join box takes a code, a link or the whole message.

## Back button (2.119.0)

`window.cbBack()` in `web/app.js` answers the phone's Back button and the ← arrows (`#topBack`, `.winback`). Each press does the first thing that applies: close an open drop-down, close the window in front (asks when something was typed), go to the page before at its scroll position (`trail`), then the project list, Home, and "press again to exit". New windows only need the class `overlay open`; new pages are noticed by themselves. Test: `tests/back-button.test.js`.

## Schedule module (project → tabs)

| Tab | What it does |
| --- | --- |
| **Schedule** | **The schedule is generated from the BoQ.** Import or add the BoQ, then tap *Generate schedule from BoQ*: each item is matched to a type of work (excavation, concrete, plastering, tiling ...) and gets a duration (quantity ÷ standard crew output per day), a crew, equipment and a material/labour split. Give a *finish by* date and the crews are scaled up until the plan fits. Tasks follow each other in BoQ order, Sunday (or Sat+Sun) is a rest day, and everything can be changed by tapping a task. |
| **Gantt** | Bar chart with parts, sections and tasks, planned vs actual progress strips, late tasks outlined in red, rest-day stripes, an as-of line and zoom. A *Progress vs plan* panel shows planned and actual progress, value ahead or behind, and the late tasks. Tap a bar to edit the task. |
| **Manpower** | Permanent and temporary types, people needed per task, peak people on site, man-days, a month grid and a daily histogram. |
| **Equipment** | Rented/owned machines per task, machine-days and a month grid. |
| **Cash flow** | Material / labour / equipment split per task, miscellaneous, overhead, profit, withholding tax and VAT; advance + interim + final payment schedule; planned value by month. |

**Start a project:** *Projects → New project*, or *New project from BoQ (Excel)* which reads your BoQ file, names the project after it and opens the Schedule tab. **Optional import:** if you already have a ready schedule workbook, *Schedule → Import a ready schedule* reads it with the contractor's layout (task sheet with `Task Name`/`Duration`/`Start`/`Finish` and a column per manpower type, an Equipment sheet, a Cash Flow sheet). **Export** writes Schedule, Man Power, Man Power Schedule, Equipment, Equipment Schedule, Cash Flow, Cash Flow Summary and Gantt sheets.

The work types and their outputs (`TEMPLATES` in `web/schedule.js`) were calibrated on the Badesa Corridor workbook: generating from its BoQ alone gives the same durations for most items (1, 3, 1, 5, 2, 25, 5, 8 days ...). They are starting values, so check them against your own productivity. Dates are tested in `tests/`.

## Everything else (from CashBook)

BoQ with progress and variation orders, interim payment certificates (VAT, retention, advance, withholding), supplier bills, daily labour, site diary, cash forecast, reminders and notifications, Excel/print exports, PIN lock, English / Afaan Oromoo / አማርኛ, Ethiopian calendar, optional Firebase sync and project sharing. The older release notes are in git history of CashBook.

> The new schedule screens are English only for now; Afaan Oromoo and Amharic fall back to English.
> The app id is `com.nhahmed.constructionpm`, so it installs next to CashBook. Google sign-in needs this package and the keystore SHA-1 registered in Firebase.
> Data is stored on the phone under its own key (`cpm.data.v1`); it does not read CashBook's data.

## Tests

```bash
node tests/schedule.test.js
node tests/payments.test.js
node tests/bug-fixes.test.js
node tests/rate-analysis-fixes.test.js
node tests/rate-analysis-fixes-screen.test.js   # real screens too
node tests/bug-fixes-screen.test.js   # real screens; needs Playwright, skipped without it
```

## Build

GitHub Actions builds the APK on every push (Actions → *Build APK* → artifact `ConstructionPM-apk`). Locally: JDK 17, Android SDK, Gradle 8.7, `gradle assembleDebug`. Builds are signed with the fixed sideload key in `app/cashbook.keystore` (public on purpose, not for app stores).

## Layout

`web/` the app (`schedule.js`, `schedule-excel.js`, `schedule-ui.js`, `i18n-sched.js` are the schedule module; `logic.js` data model; `app.js` UI) · `app/` Android WebView wrapper · `tests/` Node tests · `firebase-rules.json` database rules.

## Scheduling rules

- **Links:** each task can follow up to 3 predecessors with FS, SS, FF or SF, plus a lag (wait) or a negative lag (lead, overlap) in working days. Tasks without links follow the BoQ order.
- **Critical path:** the forward and backward pass give each task its total float and free float. Tasks with no float are critical (marked in the list and on the Gantt) and the project completion date is shown.
- **Delays:** a task can be delayed by working days, and "Reschedule delayed tasks" pushes late work forward from the as-of date. Everything linked after it moves by itself.
- **Manual dates:** a task on a fixed date is never moved. If its links would need a later date, it is flagged instead.

## Cost split and withholding tax

- Cost shares: Miscellaneous 2%, Overhead 7.5%, Profit 7.5% and three direct shares, Material 65%, Labour 15%, Equipment 3% (they must add up to 100 minus the first three).
- Built-in presets (General 65/15/3, earthwork by machine or by hand, backfilling 40/20/23, mobilization, hardcore, lean and structural concrete, reinforcement, formwork, block masonry, plaster and painting, roofing, tiling, carpentry and metalwork, plumbing, electrical) fill the split for the project or for one task. They scale to fit if the indirect costs change. The BoQ generator gives each type of work its preset. You can save up to 8 presets of your own.
- Withholding tax (default 3%, the project's own setting) is not a cost share. It is taken off each payment, and the cash flow shows the net payment after withholding.
- Projects saved before this change keep working: the withholding points moved to Equipment.

## Task IDs

Every row of the schedule has an ID, its row number (1, 2, 3 ...), as in MS Project. Type predecessors with those IDs in the task editor: `3` (finish to start), `5SS+2`, `7FF-1`. Links are stored on the tasks themselves, so when rows are added or moved the IDs change but the links stay attached to the right tasks.

## Editing in the lists

The Schedule list and the Gantt show Qty, Days and Predecessors for every task. Tap Days to change a duration, tap Predecessors to type links (`3`, `5SS+2`, `7FF-1`); they save at once and the dates, bars and link lines update. Quantity comes from the BoQ and is read-only. The page and the Gantt keep their scroll position after a save. On the Manpower and Equipment pages the tasks come first; the types, the month grid and the daily chart are sections that fold.

## Smarter generation

*Generate* now opens a **preview** first: tick or untick items, change the type of work per item, and see finish date, man-days, peak people and critical tasks before anything is saved. Choose **Trade logic** (real links and overlaps between trades, e.g. plaster starts at 50% of the block work) or **Follow BoQ order**. Tasks with a manual date are kept unless you tick them.
**Productivity** (Schedule screen) lets you edit output per crew-day, crew, equipment and cost preset per type of work, plus hours per day (8 = table) and a site-difficulty factor. *Save as my default* makes new projects start with your set.

## Holidays

*Holidays* (Schedule screen) lists days off, single days or ranges. The schedule, Gantt and cash flow skip them like a rest day. One tap adds Ethiopia's fixed public holidays for the project years; Easter (Fasika), Eid and other moving days are added by hand.

## PDF export

*Export PDF* (Schedule screen) prints every sheet of the Excel export on A3 landscape: Schedule, Man Power, Man Power Schedule, Equipment, Equipment Schedule, Cash Flow, Cash Flow Summary and Gantt. Same layout, fills and equal row heights as the Excel file; header rows repeat on every page. On Android it uses the system print dialog (Save as PDF).

## Quick edit, Gantt gestures and Undo

Tap a task (list, Gantt row or bar, "This week") to open the **quick edit** sheet: − / + for days and delay, predecessors as chips (✕ removes, ＋ adds with link type and lag), *Full edit* for everything else. In the Gantt, drag the right end of a bar to change the duration, pinch to zoom, use Day / Week / Month and ⌖ Today. Every edit, drag and Generate shows **Undo**.

## Hierarchy and Gantt columns

The schedule shows four levels, each with its own style and indentation: **Group**, **Line**, **heading-type item** (an item with no quantity or rate, e.g. "Reinforced concrete…") and **item**. Items under a heading-type item (until the next item with a number, heading, line or group) are its sub-items; use *Put under heading / Take out of heading* in the quick-edit sheet to correct a guess. Heading levels are read-only and roll up start, finish, days, value and progress. Fold with ▾ / ▸ or *Expand all / Collapse all*; Excel and PDF indent the same way.

In the Gantt, *Columns* opens a list of check boxes: Qty, Days, Start, Finish, Predecessors, Successors (Start, Finish and Successors are calculated; the choice is remembered). The Excel Gantt sheet has a Successors column too.

### Presets

Setup ▾ → Presets (also a Presets button on Productivity, Manpower, Equipment and Cash flow). A preset bundles productivity, manpower, equipment and cash-flow set-ups. Apply per part with Replace or Merge (Undo available), optionally regenerate the schedule. Save the project's set-up as your own preset; rename, duplicate, delete (built-ins can be hidden). Presets are copied into the project and kept in settings/backup.
Built-in presets: Building, Road / corridor (kerb, cobble, terrazzo, asphalt, hardcore, road marking crews and machines, cost split), Rainy season, Remote site, Fast crews.
Presets can be shared as .json files (Presets → ⋯ → Share as file, Export my presets, Import presets). Imports are validated: size limit 200 KB, file version, up to 20 presets; a same name asks Keep both or Replace.
New project and New project from BoQ first ask for the project type: Building, Road / corridor, Blank, or any saved preset. The set-up of that preset is copied into the project; the last choice is remembered.

### Norms library and gangs

Productivity assumptions come from your own productivity-norms workbook (Productivity-norms-Gamachisa_Woreda_Finance_Store, 2026-12-01): 135 works (128 from the workbook plus six added: slab and stair formwork, formwork dismantling, rock excavation by hand or breaker) in 20 categories (each folds open and closed on the Productivity screen), with the workbook's output per gang-day, typical crew per role and evidence grade (A field study, B schedule study, C planning assumption). Each BoQ line is matched in two steps: the type of work, then the activity inside it (footing, column or slab formwork). Sub-items and "Ditto" rows use the words above them.
- **Gangs:** one gang is the norm's typical crew. Duration = quantity ÷ (output × gangs); crew = typical crew × gangs. Set the number per type (Productivity) or per task (quick edit, steps of 0.5). Blank means automatic: more gangs (up to 4) are added to tasks longer than "Longest task, days" (default 20).
- **Preview** shows each activity's evidence grade; small tasks never get fewer people than the norm's minimum crew; the Excel Schedule sheet has a Gangs column. Old per-type changes that no longer apply are listed on the Productivity screen with a Remove button.
- **Site staff** (Project Manager, Store Keeper, Surveyor, Foreman, Accountant, Cashier) are the permanent roles and are counted once for the whole site, not inside each task.
- Near-duplicate roles are merged (Mason / Concrete Lead → Mason, Tile Setter → Tiler, Steel Fixer → Bar Bender, Plumber / Pipe Fitter → Plumber). Trade assistants (Assistant Carpenter, Tile Assistant...) replace the generic Helper.

### Fewer types on the Productivity screen
The screen lists only the work types used in the current project (plus any you edited). Tick "Show all types" to see the rest, or use "Hide this type" on a type you never use; "Show the hidden types again" restores them. The library has 127 norms in 17 categories (Landscaping and Miscellaneous are merged).

### Earthwork, carpentry and masonry norms
Earthworks follow the BoQ wording: bulk, pit or trench, depth up to 1.5 m or 1.5–3.0 m, ordinary soil, soft rock or hardrock, fill around foundation, fill under hardcore (95% MDD), stone hardcore and cart away. Every one of them has a manual and a machine version (excavator and tippers, loader, roller). On the Productivity screen choose **Earthwork method**: Auto (machine from a quantity you set, 100 by default; hardrock always uses the breaker), Always manual or Always machine. The method is applied when the schedule is generated; to change one task, change its type in the task editor. Carpentry and Joinery is its own category (eucalyptus truss chords and members, purlins, fascia, wooden doors and frames, windows, cabinets, shelves, handrail); Masonry gained faced stone, stone retaining wall and parapet wall and holds the masonry drain. Output figures are planning drafts (grade C) to be revised.

### Units and the Gantt chart
- **Units:** a BoQ line is matched to a type of work rated in its own unit. A thickness turns m² into m³ and a stated size ("150 x 275 cm") turns a count into m²; lean concrete is rated in m². Valves, taps, sanitary accessories, window sills, ridge caps, concrete gutters and gates have their own norms. When no norm has the line's unit, a general output for that unit is used and the preview marks the line with ⚠ ("Unit check"); change its type in the preview list.
- **Gantt on screen:** critical tasks are red, the dark part of a bar is the actual progress (with the percentage), sections and groups are summary brackets, **Fit** zooms the whole project into the screen, **Names ↔** changes the width of the name column.
- **Gantt in the PDF:** the PDF now holds the same chart as vector pages (A3 landscape): month band, rest-day stripes, today line, critical and progress bars, dependency links, legend, header repeated on every page, folded sections left folded. The Gantt button bar also has **PDF** next to Excel.

### Trade logic
- **Sequence:** roof timber (trusses, purlins, fascia) comes before the roof sheets; joinery (doors, cabinets, shelves) after plaster; steel roof trusses before the roof; fixtures, devices and fittings (basins, WCs, sockets, lights, sprinklers, cameras, fan coil units) after the finishes; demolition first; lightning protection after the roof; site cleaning, landscaping and road layers last or after their base.
- **MEP and Special Systems** is a norm category: HVAC (fan coil, air handling, duct, grilles, pipework), fire-fighting and alarm, CCTV and data, generator, transformer and lift, lightning and earthing, cable tray. Outputs are drafts (grade C) to revise.
- **Productivity screen:** "Same work in different top-level groups at the same time" gives each top-level BoQ group its own crew (off by default; use it for separate blocks, not for Substructure then Superstructure). "Warn when people on site go above" shows a warning in the preview when the peak is higher.

**Concrete order (trade strategy).** Structure follows a fixed ladder: lean concrete under footings → footings → footing columns → lean concrete under the stone foundation → stone foundation (below, then above NGL) → grade beams (with their bedding) → ground slab → elevation columns → top tie beams and lintels → blockwork. Lean concrete is placed by its stated purpose (footing, masonry foundation, grade beam, slab). Inside each step rebar starts first, formwork follows a day later (and after the previous pour), concrete starts when formwork and rebar are done. Rebar lines have no element, so they take the step of the concrete and formwork under the same heading. Blockwork starts after the top tie-beam concrete plus the days set in Productivity (*curing and formwork removal*, default 7 days). Lines under a "formwork" heading stay formwork even when their own words say "concrete bedding"; capital-letter section titles no longer give their words to the lines below; truss timber (chords, diagonals) comes before the roof covering even in another section; fire extinguishers go in at the end.

## Windows app

The Windows version is the same `web/` app inside a small Electron wrapper (`electron/`). Nothing in `web/` is copied by hand: the build copies it, so a change made once is in both the Android app and the Windows installer. The installer takes the Android version number.

- **Build:** the *Build Windows installer* workflow (GitHub → Actions, runs on a push that touches `web/` or `electron/`, on `v*` tags, or by hand) makes `ConstructionPM-Setup-<version>.exe`; download it from the run's *ConstructionPM-windows* artifact (or from the release for a `v*` tag). Locally: `cd electron && npm install && npm start` (test) or `npm run dist` (installer).
- **Data:** kept on that PC (localStorage and photos in the user's profile), separate from the phone. Move a project with *Backup* → *Restore*, or use *Online backup* (email and password sign-in; Google sign-in is the Android app only).
- **Files and printing:** exports open the normal *Save as* box; print uses the Windows print dialog (choose *Microsoft Print to PDF* for a PDF). Phone-only parts (contact picker, reminders) are hidden.
- The installer is not code-signed, so Windows SmartScreen shows "Unknown publisher": *More info → Run anyway*.

## Roles in shared projects

When you share a project (Project overview → *Share this project online*) you invite each person with a role. The role decides which records the person can change; it is checked in the app and by the database rules (`firebase-rules.json`).

| Role | Can change | Costs |
|---|---|---|
| Owner | everything, members and roles | seen |
| Editor (older role) | everything | seen |
| Engineer | project details, BoQ, schedule, progress, diary, labour | seen |
| Supervisor | progress, diary, labour (the rest is read-only) | seen |
| Site / Foreman | progress, diary, labour | **hidden** (no rates, amounts, payments, bills, cash flow, wages, Excel/PDF of money) |
| Accountant | certificates, bills, project details | seen |
| Viewer | nothing | seen |

- Progress is its own record per BoQ row, so site staff enter progress without touching rates, and an engineer editing a rate does not clash with it. Projects shared before this change are converted the first time they sync.
- Hiding costs is done in the app, not in the database: a technical person with the Firebase login could still read the rates. If that matters, ask for the cost records to be split out.
- The Firebase connection is fixed in `web/cloud-config.js` (since 2.99.13 it can no longer be changed in the app; a URL or key typed in an older version is ignored).
- **After updating the app, publish `firebase-rules.json`** (Firebase → Realtime Database → Rules). The old rules reject the new roles. The file holds the rules of all three apps on this Firebase project (Construction PM, CashBook and TruckBook, which keeps its data under `truckbook/`). The same file is in all three repos: when a rule changes here, copy the file to the other two.

### Flexible sharing

- **Invites.** *Invite someone as* → pick a role, an expiry (1 day, 7 days, 30 days or until you cancel) and *Only one person can use it*. The app writes a ready message (what to install, where to paste, the code, the end date): copy it or share it. The person can paste the whole message under *Join* (Settings → Online) or on the project list with *🔑 Join with invite code*; the code is found inside it. *Invites you made* lists every invite with its use and a *Cancel* button. People who already joined keep their access when an invite is cancelled.
- **Custom permissions.** Tick *Choose exactly what this person may change* for an invite, or tap *⚙ Permissions* on a person already in: project details & schedule, BoQ, progress, diary, workers, attendance, certificates, bills. The role is the starting point; the ticks override it.
- **Costs switch.** *Can see costs, rates and money* is separate from the role, so a supervisor can have costs hidden or a site person can have them shown.
- **Approval of progress.** Turn on *Progress entered by people who are not approvers must be approved first*. Owner, engineer and supervisor approve by default (changeable per person with *Can approve progress entered by others*). Everyone else's quantities go up as pending entries: they see them on their own phone (marked as waiting), but the approved quantity, certificates and totals do not change until an approver taps *Approve* (or *Reject*) in *Progress waiting for approval* on the project overview. The database rules enforce it. Limits: one pending entry per BoQ row (a newer entry replaces the older), and attendance and diary entries are not part of approval.
- **Activity.** *Activity* on the project overview shows who changed what and when (progress, BoQ, certificates, workers, approvals…), newest first, last 100. Every member can read it; the owner's phone trims it to the latest 300 entries. It records each upload with a short summary, not every keystroke.
- Cost hiding is still in the app only, not in the database (see above).
- **Publish `firebase-rules.json` again after this update.** Invites now carry expiry and rights, and the rules read them; with the old rules, joining and custom permissions fail.


## Notes batch (November 2026)

- **Client tab order:** IPC-Final at the top, then the highest IPC down to IPC-1, and the Advance payment last.
- **Project list:** the project changed most recently is always first (BoQ, progress, certificates, diary, labour or a change that arrives by sync count; opening a project does not).
- **Gantt PDF:** *Gantt PDF* first asks which columns to print (Qty, Rate, Amount, Days, Start, Finish, Pred., Succ.); the choice is remembered. Rate and Amount are also available as columns on the Gantt screen. People who cannot see costs never get Rate or Amount.
- **Project row:** the BoQ list starts with one row for the whole project (name, client, location, items, progress, total); the Schedule list, the Gantt screen and the Gantt PDF start with one row for the whole project (start, finish, working days, value, progress).
- **Cancelling a certificate:** *Edit → Delete* on the certificate card removes it (any certificate, not only the latest); *Undo* brings it back from the bin.
- **Foldable summary panels:** the summary panels at the top of the screens (project schedule, progress vs plan, critical path, cost split, cost summary, BoQ total, client and cost summaries, reminders…) are folded by default and show one key figure in their header; tap the header to open. The choice is remembered. *Fold all / Unfold all* sits above them. Reminders open by themselves when something is overdue; the critical path opens when the plan has slipped.
- **Computer screens:** on windows 900 px wide or more every screen uses the whole width, and the Gantt chart fills the window height (the *Fit* button fits the whole period to the width).

## Office look and computer layout
- New look for Windows and Android: white pages, grey lines, one blue accent, no gradients (dark mode kept).
- Windows / wide screens (900px and up): left sidebar replaces the bottom bar; BoQ and the schedule list are real tables with sticky headers (click a row to edit, ⋯ for the row menu, "Done to date" edited in the table). Phones keep the card rows.
- Keyboard (computer): Ctrl+1/2/3 switch section, Ctrl+F search, Esc closes the top window. Summary cards sit in one row on wide screens.
- More: right-click a BoQ or schedule row for its menu/edit; bills show in two columns on wide screens; the "bills due" banner folds to a 🔔 chip when tapped; Settings → Density (Comfortable/Compact) and Text size (per device); phones get 44px touch targets and sticky action buttons in windows.
- Master-detail (computer): click a BoQ row to see its details in a pane on the right (Edit and ⋯ buttons there); double-click opens the editor. Swipe (phone): on BoQ and schedule rows swipe left for the row menu, right to edit.

### Productivity screen (improved)
- One table of norms: Code, Work, Unit, Output per gang-day (edit it right in the row), Library value, Crew, Grade, and for this project the number of BoQ lines and days each type of work takes. Changed rows are highlighted; ↺ puts a row back to the library value; ▾ opens crew, equipment, gangs, preset and a note.
- Search box, and a list filter: Used in this project / Changed by me / All norms. Category rows fold.
- The bar at the top shows the finish date, working days, man-days and peak people with your norms, against the saved norms, and updates as you type. Days per type of work show the change in brackets.
- Project settings (hours per day, difficulty, longest task, earthwork method ...) are folded into one line above the table.
- My norms: add your own norm (or copy a library norm and change it); it is kept in the project and can be picked as the type of work of a task.
- Export to Excel and Import from Excel: edit the "Your output" column (and crew, equipment, note) in Excel; rows without an ID are added as your own norms.
- Site actual (learning from progress): whenever "done to date" of a BoQ line changes, the app notes the date and the quantity (history of up to 80 notes per line, kept in the line's progress record and synced). The Productivity table compares the real quantity per working day with what the plan expected in the same days and shows the measured output with the difference in %; "Use" copies it into the row. A figure appears only after at least 3 working days and 20% of the quantity done. Progress that was already entered before this version counts as "under way, start unknown": only the quantity added after that day is used.

## Learning from real BoQs (Gamachis / Kuni set)
Three more BoQs (Finance Store, Type D clinic, Health post) were run through the importer and the generator and the mismatches fixed:
- Units: the `№` sign and `EA/EACH` are Nº; a ditto mark (`"`, `do`) in the Unit column takes the unit of the line above.
- Words after "price shall include / including / complete with" (and in the heading above) are accessories, not the work: "ceiling … price includes emulsion paint" is a ceiling, not painting. A line that starts with "complete with / with …" takes the work of the item above (a distribution board's accessories).
- "Ditto but …" lines take the work of the item above (ditto paint to a ceiling is ceiling paint).
- Door and window schedule codes (`W1 = 150x200`, `D2 : 90 x 210`) are windows and doors; the heading gives the material.
- Lean concrete in m³ is converted to m² with its thickness; a concrete slab under a heading that only mentions its formwork stays concrete.
- Spelling variants: reinformcement, masonery, concret, porcelin; `Ø8mm` / `Diam.10mm` under a reinforcement heading are rebar; rendering is plaster; brick walls, RHS/CHS steel, stone pavement, storm pipes, window sills and half-ditches, electrical points with the № sign.

## Take-off shared with the team, and "Add to progress"
- Take-off lines now live in the project (like bills), so everyone with the progress right sees them: each has a date, the person who measured it and a mark when it was added to progress. They sync as records `t<id>`; Owner, Edit, Engineer, Supervisor and Site can write them (custom letter `g` gives the right), Accountant and Viewer only read.
- **Add new measurements to progress** (in the take-off sheet) adds every line not yet marked to the item's done quantity and marks the lines with today's date. If progress needs approval for the person, it goes through the normal approval.
- Update Progress shows a 📐 button with the take-off total per item and a warning when the entry is more than 10% away from it.
- Lines saved on a device by the old version stay there until someone taps **Import measurements saved on this device** once (on one device only).
- **Publish `firebase-rules.json` again.** The rules now accept the `t` records; with the old rules, take-off lines made by non-owners are rejected and do not reach the others.

### Take-off Excel export
**Export Excel** in the take-off sheet writes a *Take Off Sheet* in the layout of the Waajjira Maallaqaa workbook: title and Project / Location / Client box, double-ruled header `T | D | S | Unit | Description`, BoQ headings and item headings in bold, one dimension per row (`L=`, `W=`, `H=`), a result row with a live formula (`=B*C*C*C`), `(+)` / `(-)` rows for several measurements of one item, and a grey bold *Total* row (`=SUM(...)`). Date and measurer are written after each location note. A4 portrait, header rows repeated on every page and frozen. Code: `web/qto-excel.js`.

**Certificate export.** The certificate workbook (Certificate, Summary, BOQ) now also carries the *Take Off Sheet* tab, filtered to measurements dated up to the certificate date. In the BOQ tab, an item's *Current quantity* becomes a live formula (`='Take Off Sheet'!D<total row>-<previous>`) when the take-off total equals the certificate's cumulative executed quantity; otherwise it stays a plain number. The Summary + BOQ export does the same with all measurements, against the last certificate. Advance and retention workbooks are unchanged.

### Takeoff and bar schedule screens
- **🔩 Bar Schedule** button sits next to **📐 Quantity Takeoff** on the BoQ page (the per-item 🔩 Bars button still opens it with that item's part and diameter preselected).
- **One popup to add and edit**: *+ Add measurement* / *+ Add bar line* open the same window as ✎ Edit (*Save changes*, or *Save and add another* for a new line). Deleting asks for confirmation every time.
- **Takeoff register** columns: BoQ | N | L | W | H | Qty | Unit | Note. The BoQ number and description appear only in the item's title row and the sum row says *Total*. **Bar schedule register** keeps its order and adds *Total Length* before kg. Both fit a 360 px phone without sideways scrolling.
- **From another BoQ item** (measurement type): a line whose quantity = factor × the take-off total of another item (plus its bar weight), signed, kept up to date when that item changes, written to Excel as a live formula (`=0.2*D33`). Cartaway = 0.2 × clearing + bulk + pit + trench (add a deduction line for backfill taken from the site).

- **Check line** on each BoQ item with takeoff or bar lines: `Takeoff 120.00 · Progress 150.00`; it turns amber with *differs by 30.00* when the measured total and the done quantity disagree (display only, nothing is blocked).
- **Decimals** (Edit project → *Decimals shown in quantities*, 0–4, default 2): the Takeoff and Bar schedule screens and the number format of results and totals in the Excel exports use it. Calculation always keeps full precision, so totals never drift; only the display is rounded (the Excel cells are live formulas, as before).

### Bar schedule (reinforcement)
- **🔩 Bars** appears next to 📐 Takeoff on BoQ items whose unit is kg, ton or quintal. You pick the **part of the building** (the BoQ heading above the steel items, such as *A. Substructure* / *B. Super structure*) and the **diameter**; the line goes to the steel item of that part whose text has that diameter number (`a. Ø8mm`, `c.Ø10mm`, `12mm`). A diameter with no item stays in the bar schedule only (a warning shows). Each line is a bar mark: group (Footing pad, Grade beam, Ground floor mesh…), location, B.No, shape, diameter ø6–ø32, length of one bar, bars each, members, date. Length, bars each and members accept sums (`10.65+12+10.6`, mesh `6.8/0.2`). Weight = length × bars × members × kg/m of the diameter; totals per diameter show on top of the register.
- **Shared like the take-off** (key `r<id>`, same rights as progress); lines carry date and name. **Add new bars to progress** adds the new weight in the item's own unit (kg, tonnes ÷1000, quintals ÷100) and marks the lines. The 📐 figure in Update Progress includes the bar weight.
- **Excel** in the layout of the *Sub-Str* sheet of the Gamachis PP workbook: project block, grey group rows, `Location | B.No | Shape | ømm | Length | Total No Of Bars (Each, Member, Total)`, one column per diameter, Total Length, Weight (Kg/m), Total Weight in Kg, contractor / supervisor lines. Formulas are live (`=IF($E12=10,PRODUCT($F12:$H12),"")`, `=SUM(...)`). Code: `web/bars-core.js`, `web/bars-excel.js`, `web/bars.js`.
- **Certificate and Summary+BOQ export** carry one bar sheet per part of the building, named *Bar Schedule Sub-Str* / *Bar Schedule Sup Str* (titles SUB STRUCTURE / SUPER STRUCTURE BAR SCHEDULE; other headings use their own name), each with the members as group rows. The latest certificate carries every line; an earlier one only lines up to its date. The *Take Off Sheet* gets a *Steel reinforcement bar (refer bar bending schedule for Sub-Str.)* block with one kg row per diameter linked to the sheet's Total Weight cell; the BoQ *Current* quantity links to that row (tonnes ×0.001) when it equals the certificate's current quantity.
- **Publish `firebase-rules.json` again** (it now accepts `r` records).

### Take-off and bar schedule are per payment
- A measurement or bar line belongs to the payment whose period contains its **date**: after the previous certificate's date, up to this certificate's date. Lines dated after the last certificate (and undated ones) are the open payment; the latest certificate takes them. The take-off and bar schedule screens have a **Show payment** selector (default: after the last certificate; *All payments* shows everything).
- **Certificate export:** the *Take Off Sheet* and *Bar Schedule* sheets hold only that payment's lines. The BOQ *Current* quantity is a live link to the sheet totals (`='Take Off Sheet'!D12`, bar weight × 0.001 for tonnes) when they equal the certificate's current quantity; Previous and To date come from the earlier certificates as before.
- **Summary + BOQ export:** not tied to a payment. Summary and BOQ stop at the Amount column (no Previous / Current / To date), followed by the whole Take Off Sheet and Bar Schedule.

### Productivity norms: your workbook is the library
- The built-in library is now exactly your norms workbook: 128 works with your ids (et001–et128), names, output per gang-day, crews and equipment. Min / max are −30 % / +30 % of the output and the crew range is ±25 % of your crew.
- Added norms et129–et135 (not in your workbook, taken from the earlier library): slab formwork 15 m²/day, stair formwork 6, formwork dismantling 25, soft rock manual 2 m³/day, hard rock jackhammer 1.5, soft rock excavator 100, hard rock hydraulic breaker 30.
- BoQ lines are matched to these works by the same rules as before (footing, column, slab, plaster coats, manual or machine earthworks…). The old depth, soil-class and rock variants no longer exist; excavation is bulk or pit / trench, manual or machine (machine from the *Machine from* quantity, as set on the Productivity screen).
- Schedules saved with the first library are converted once on opening (task norms and your overrides move to the matching new work; version flag `sched.nv = 2`).
- **Import norms** now matches rows by work name (the id only when the file has no name column), so a workbook exported from an older build still lands on the right works.
