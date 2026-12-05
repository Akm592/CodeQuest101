# Repository Guidelines

## Project Structure

- `frontend/` contains the React, TypeScript, and Vite app. Put visualizers and tutor UI in `frontend/src/components/` and reusable logic in `frontend/src/lib/`. Bundled assets live in `frontend/src/assets/` and public static files in `frontend/public/`.
- `backend/` contains the FastAPI service. Routes, Gemini integration, and Pydantic schemas live under `backend/app/`. Backend tests live in `backend/tests/` and database migrations in `backend/supabase/migrations/`.

## Build, Test, and Development

Run commands from the corresponding project directory.

- **Frontend (Node.js 24)** — Run `npm ci` to install dependencies and `npm run dev` to start Vite. Use `npm run lint` for ESLint and `npm run build` to type-check, bundle, and prerender public routes.
- **Backend (Python 3.11)** — Create and activate a virtual environment, then run `pip install -r requirements-dev.txt`. Start the API with `uvicorn app.main:app --reload --port 8000` and lint with `ruff check .`.

Use each project's `.env.example` to configure `frontend/.env.local` and `backend/.env`. Set `VITE_API_URL` to `http://localhost:8000` for local development. Keep private credentials out of Git and frontend environment variables.

## Coding Style

Use two-space indentation in TypeScript and TSX, PascalCase for React components, and camelCase for functions and variables. Follow the surrounding file's quote and semicolon style. Reuse `VisualizerControls` for playback. In Python, use four-space indentation, snake_case for functions and modules, and PascalCase for classes. Ruff is configured for double quotes and a 120-character line length.

## Testing

Run `npm test` for Vitest. Keep `*.test.ts` files beside the code they exercise and assert expected algorithm results and steps. Run `pytest -q` for backend `test_*.py` files. Both suites validate the shared visualizer scene fixtures in `frontend/src/lib/scene/fixtures/`, so run both when changing the scene contract. CI sets no numeric coverage threshold. For frontend changes, also run `node scripts/controls-lint.mjs` and `python3 scripts/check_guide_solutions.py`.

## Commits and Pull Requests

Use concise, action-led commit subjects such as `Add Vector Search page to the ML & AI section`. Open a pull request describing what changed, why, and which checks passed. Link related issues when available and include screenshots for visible changes.

## Rules for Agents

- **Content is the product.** Unless the owner asks for a content change, do not change any visualization's content: its logic, data, explanations, "How it works" guides, Python solutions, `DataFitCard` text (`lib/ml/dataFit.ts`), Resources links, or the title, seoTitle and description in `catalog.tsx`. Redesign work changes UI, styling and layout only. Afterwards, check the diff to confirm no content changed.
- **Ask, don't assume.** Before writing new user-facing text or facts (copy, complexity notes, FAQs), ask the owner. If something is unclear or context is missing, ask instead of guessing.
- **Leave other people's work alone.** Never commit, revert or reformat uncommitted edits you did not make. Stage only your own files by name, never with `git add -A` or `git add .`.
- **Commit and push only when asked.** Vercel deploys `main` straight to production. Do large changes on a branch and merge them in one go.
- **Check external links.** Before adding a link, confirm it works (`curl`, or YouTube oEmbed for videos). Never write a URL from memory.
- **Clean up.** Delete throwaway scripts such as screenshot or probe scripts before committing.

## Theming (Light and Dark)

- Colors are HSL tokens in `frontend/src/index.css`: the light palette is in `:root` and the dark palette in `.dark`. Tailwind reads them through `tailwind.config.js`.
- Use tokens instead of fixed colors: `bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, `text-primary`, and the `viz-*` colors.
- For translucent overlays, use `ink/<alpha>` (the text color: dark in light mode, white in dark mode) and `well/<alpha>` (a recessed shade). Do not add new `bg-white/…`, `border-white/…` or `bg-black/…` classes.
- Use `text-white` only on solid colored fills. On neutral surfaces, use `text-foreground`.
- If a palette color is needed only for dark mode, pair it: `text-sky-700 dark:text-sky-300`.
- Canvas, SVG data-URL and React Flow code must read the theme with `useTheme()` from `src/lib/theme.ts` and include `theme` in the effect dependencies so they repaint. React Flow marker IDs are built from color strings, so pass a concrete hex value for each theme, not `var(...)`.
- On a first visit the site follows the device setting. The inline script in `index.html` applies the theme before the first paint. `ThemeToggle` saves the user's choice in `localStorage.theme`.
- Text must reach 4.5:1 contrast in both themes. Check with `COLOR_SCHEME=light` and `COLOR_SCHEME=dark` (see below).

## Adding a Visualizer or Page

- Register it in three places: `App.tsx` (lazy import and route), `components/homepage/catalog.tsx` (entry, `VisualizationKey`, lucide icon) and `scripts/ui-consistency-check.mjs` (`VISUALIZERS`). Prerendering reads routes from the catalog.
- ML pages:
  - Follow the existing pattern: concept figures, an interactive stepper, worked maths, failure cases, an `AlgorithmGuide` with Python, and a checked `Resources` section at the end.
  - Every page needs a `group` in `catalog.tsx`.
  - Model pages also need a `lib/ml/dataFit.ts` entry; `dataFit.test.ts` enforces this.
- Look at every new page in a real browser in both themes before calling it done.

## Full Verification

From `frontend/`:

```
npx tsc -b && npx eslint src && node scripts/controls-lint.mjs && npx vitest run && python3 scripts/check_guide_solutions.py
VITE_SUPABASE_URL=https://x.supabase.co VITE_SUPABASE_ANON_KEY=dummy npm run build
npx vite preview --port 4173   # in the background
ORIGIN=http://localhost:4173 COLOR_SCHEME=light node scripts/ui-consistency-check.mjs   # then COLOR_SCHEME=dark
```

- Lint has existing warnings but must stay at 0 errors.
- The UI check takes several minutes, so run it in the background:
  - `SHOW_ALL=1` prints every failure;
  - `CHROME_PATH` selects the browser;
  - the landing-page "background banding" failure also occurs in production.
- A few slow animation tests can time out when the CPU is busy. Rerun them alone before treating them as failures.
- Stop the preview with `pkill -f "vite preview"` in its own command. In a combined command it can kill its own shell.
- In Playwright, don't call `.click()` on a button that may be disabled: it waits out the 30-second timeout. Check `isEnabled()` first.
