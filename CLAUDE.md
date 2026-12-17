# ShowIsHere

- Backend: Django + DRF in `backend/`; it also runs inside the browser (Pyodide) for the GitHub Pages build, so keep it pure Python.
- Frontend: React + Vite + TypeScript in `frontend/`.
- Deploy: pushing to `main` runs `.github/workflows/pages.yml`: build, deploy to GitHub Pages, then the end-to-end tests run against the live site and their report is published at `/showishere/reports/`.

## Tests are part of every change
When adding a feature or changing behaviour, add or update the BDD scenarios in `e2e/features/` (and steps in `e2e/steps/`) in the same change. See `e2e/README.md` for conventions. If a scenario documents a bug that is not fixed, tag it `@known_bug`.
