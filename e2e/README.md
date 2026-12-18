# End-to-end BDD tests

Behaviour tests written in Gherkin (`features/**/*.feature`) and run with
[pytest-bdd](https://pytest-bdd.readthedocs.io) + [Playwright](https://playwright.dev/python/).

They run automatically after every deployment (`.github/workflows/pages.yml`, job `e2e`)
against the live site, and the report is published with the site:

- All runs: https://sanketc001.github.io/showishere/reports/
- Latest run: https://sanketc001.github.io/showishere/reports/latest/

Each scenario in the report lists its steps with a screenshot taken after every step,
any error, JavaScript/console errors, and a video of the whole scenario. The newest
3 runs keep screenshots and videos on the page; older runs keep their results, and the
CI run keeps the full media as the `e2e-reports` / `e2e-results-raw` artifacts for 14 days.

## Run locally

```bash
cd e2e
python -m venv .venv && .venv/Scripts/activate      # or source .venv/bin/activate
pip install -r requirements.txt
python -m playwright install chromium

pytest -n 4                         # everything, against the live site
pytest -m kyc                       # one area (markers in pytest.ini / feature tags)
pytest -k "early bird"              # scenarios whose name matches
E2E_BASE_URL=http://localhost:5173 pytest -m smoke   # against `npm run dev`
E2E_HEADED=1 pytest -k "Home page"  # watch the browser
python report/build_report.py run --results results --out results/report   # HTML report
```

Settings: `E2E_BASE_URL`, `E2E_CHANNEL` (`msedge`/`chrome` to use an installed browser),
`E2E_HEADED=1`, `E2E_VIDEO=0`, `E2E_RESULTS`, `E2E_ADMIN_USER`, `E2E_ADMIN_PASSWORD`.

## Layout

| Path | What |
|---|---|
| `features/<area>/*.feature` | Scenarios. One file per page or flow. |
| `steps/common_steps.py` | Generic steps: open a page, click, fill, see text, toasts, logins. |
| `steps/<area>_steps.py` | Steps specific to an area. Loaded automatically. |
| `support/app.py` | `App` helper: boots the site, client-side navigation, OTP, logins. |
| `support/personas.py` | Seeded accounts (approved organizers, admin, check-in staff). |
| `conftest.py` | Browser fixtures and the recorder that writes `results/`. |
| `report/build_report.py` | Builds the HTML report and the index of runs. |
| `tests/test_features.py` | Collects every feature file; never needs editing. |

## Adding or changing tests

Whenever a feature is added or its behaviour changes, add or update scenarios in the same
change:

1. Put scenarios in the matching `features/<area>/` file (or a new file). Tag the
   `Feature:` with its area (`@public`, `@buyer`, `@organizer`, `@kyc`, `@wizard`,
   `@event_tabs`, `@admin`, `@checkin`) and `@mobile` on phone-sized scenarios.
2. Write steps the way a user would describe the behaviour. Reuse the steps in
   `steps/common_steps.py` first (`grep -h "@\(given\|when\|then\)" -A0 steps/*.py`).
3. New step definitions go in `steps/<area>_steps.py`. Step text must be unique across all
   step files.
4. Keep each user action its own step: every step gets a screenshot in the report.
5. If the site does not behave as specified, keep the scenario, tag it `@known_bug` and
   describe the bug in a comment above it. It shows as "Known bug" in the report until
   fixed; when it starts passing it shows as "Bug fixed?" so the tag can be removed.

Gotchas:
- Step text must be unique across all step files (pytest-bdd registers steps by text; the run
  stops with an error if two files define the same text). Start new steps with distinct words:
  a common step like `I fill "{label}" with "{value}"` also matches longer texts with quotes.
- `parsers.parse` placeholders never match an empty string; write a separate step for "clear".
- Playwright dismisses browser `confirm()` dialogs by default; accept them explicitly
  (`page.once("dialog", lambda d: d.accept())`) before clicking a delete button.
- Toasts disappear after ~3.5 s. Read OTPs with `app.next_otp()` right after the click
  (the last one stays in `app.vars["last_otp"]`).
- Admin pages render inside an iframe: use `page.frame_locator(...)` (see `steps/admin_steps.py`).
- The seat map creator (`frontend/public/seat-editor`) opens in `<iframe title="Seat map editor">`
  and talks to the wizard with postMessage; see `steps/seatmap_steps.py`. Seat maps are drawn as
  SVG with one `[data-seat="Row A · Seat 1 · VIP"]` element per seat.
- `app.go()` pushes history entries without a React Router key; to test "a fresh page", click the
  real link or button the way a user would.

Notes about the site under test:
- Every scenario gets a fresh browser, so a fresh copy of the seeded database (the
  GitHub Pages build runs Django in the browser). Booting takes ~20-30 s per scenario.
  Each browser tab has its own database, so a flow spanning roles (organizer submits,
  admin approves, staff checks in) must happen in one tab.
- The portal caches the organizer profile; reload the page to see a status the admin changed.
- Check-in staff codes are valid 09:00-23:00 IST on the event date unless cleared.
- After the first page load use `app.go(path)` (client-side navigation) rather than a reload.
- OTPs appear as a "Demo OTP: 123456" toast; `app.next_otp()` reads the newest one.
