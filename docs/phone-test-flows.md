# Phone test flows for Construction PM

Plain-language flows to run on a real Android phone (by hand, or with
[google/artemis](https://github.com/google/artemis): `uv run artemis run "<flow>" --profile pro`).
Each flow ends with a CHECK line: what must be true when it is done.
Use a test project, never real project data. Install the newest APK first.

## Setup (once)
1. Computer with Python 3.12+, an Android phone with USB debugging on (or an emulator), and the APK installed.
2. `git clone https://github.com/google/artemis.git && cd artemis && ./start.sh` (Windows: `start.bat`).
3. Put your AI model key in `.env` (see `.env.example`), then try `uv run artemis run "Open Settings and tell me the battery level" --profile flash`.
4. Run a flow below with `--profile pro`; watch it in `uv run artemis ui` (http://localhost:8000).

## 1. New project from BoQ
Open Construction PM. On Contract Projects tap "New project", choose "From BoQ (Excel)", pick the test BoQ file, confirm the preview.
CHECK: the project opens and the BoQ shows the imported items; the project overview shows a "Next step" card.

## 2. Restore points
In the project overview tap "More", choose "Save restore point now", name it "Baseline". Go to Planning > Schedule, generate the schedule. Back on the overview tap "More" > "Undo last action" and confirm.
CHECK: the schedule is empty again; "More" > "Restore points" lists "Baseline" and "Before restore: Generate schedule".

## 3. BoQ search and filter
Open Cost > BoQ. Type "concrete" in the search box. Then clear it and choose Filter > "No rate".
CHECK: the result line says "n of m items"; totals at the top do not change; Clear shows all items again.

## 4. Drop-down menus
On the BoQ page tap "Measure", then "Add", then "More".
CHECK: each opens a list under its button; Measure has Progress, Takeoff, Bars; tapping outside closes the list.

## 5. Price library setup
Open Cost > Rates > Price library, tap "Setup".
CHECK: one list with seven actions (import, overhead and profit, VAT, zone, starter lists, old-price limit, mark checked).

## 6. Certificate from progress
Enter progress on two BoQ items. Tap "Create certificate from progress" and save the certificate.
CHECK: the Client tab lists the certificate; the "Next step" card no longer offers a certificate.

## 7. Cash forecast
Tap the bell icon.
CHECK: "Cash forecast" is the first row; tapping it opens the forecast.

## 8. Shared Documents project (two phones, signed in with two accounts)
Phone A: New project with documents > Empty, share it with phone B. Phone A taps "Start editing". Phone B opens the project.
CHECK: B sees "A is editing" and can only view; after A taps "Finish editing" B can tap "Start editing".

## 9. Role check
Open the same project as a Supervisor or Site user.
CHECK: costs are hidden; Progress, Takeoff and Bars still work.
