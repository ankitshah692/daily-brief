# Morning Brief

A calm, editorial daily morning paper — no framework, no build step, no backend, and no tracking.

## How it works

Morning Brief separates **static code** (on `main`) from **daily content** (on the orphan `content` branch):

1. **Daily gather (`.github/workflows/gather.yml` at 11:00 UTC)**:
   - `scripts/fetch_feeds.py` fetches configured RSS/Atom feeds (`config/sources.yml`) and non-X watchlist feeds (`config/watchlist.yml`) into `inbox/<date>/feeds.json`.
   - `scripts/gather_gemini.py` calls the Gemini API (`google-genai` with Google Search grounding) once per active section in `config/sections.yml` using `prompts/gather_gemini.md` and writes `inbox/<date>/gemini.md` with grounded source URLs.
   - Both inbox files commit exclusively to the `content` branch (never `main`).
2. **Collation & publishing**:
   - The collation step reads `inbox/<date>/gemini.md` and `inbox/<date>/feeds.json`, verifies links, writes `content/<date>.json` and updates `content/index.json` on the `content` branch.
3. **Static web app (`main`)**:
   - Plain HTML, CSS, and ES modules (`index.html`, `archive.html`, `assets/css/`, `assets/js/`).
   - Reads `index.json` and `YYYY-MM-DD.json` from `DATA_BASE_URL` in `assets/js/config.js` (defaulting to the raw GitHub URL of the `content` branch, or `./content-sample` when `?local=1` is set).
   - Renders client-side Mermaid diagrams (lazy-loaded on expand, themed for light and dark, with a safe `"Diagram unavailable"` fallback).
   - Saves read checkboxes and light/dark preference locally in `localStorage`.
   - Includes `manifest.webmanifest` and a network-first `sw.js` service worker.

## Run locally

Serve the repository root with any static HTTP server (ES modules require HTTP rather than `file://`):

```bash
python3 -m http.server 8000
```

Then open:

- Sample day (`2026-12-08`): `http://localhost:8000/?local=1`
- Previous sample day (`?d=`): `http://localhost:8000/?local=1&d=2026-12-07`
- Missing-day fallback ("late" banner): `http://localhost:8000/?local=1&d=2026-12-09`
- Archive page: `http://localhost:8000/archive.html?local=1`
- Theme preview override: append `&theme=dark` or `&theme=light`

To test the gather scripts locally (without calling GitHub Actions):

```bash
python3 -m pip install google-genai pyyaml
python3 scripts/fetch_feeds.py --date 2026-12-08 --out-dir /tmp/inbox
python3 scripts/gather_gemini.py --date 2026-12-08 --out-dir /tmp/inbox --dry-run
```

## Add a section

1. Add an entry under `sections:` in `config/sections.yml` with `id`, `title`, `cadence` (`daily` or `weekly`), `max_items`, `tags`, `focus`, and `sources_hint`.
2. Optionally add matching RSS/Atom feeds under `sources:<id>:` in `config/sources.yml` (never add `x.com` or scraping URLs).
3. **No frontend code changes are required** — unknown section `id`s automatically render in `index.html` using neutral editorial styling and a default bookmark icon.
4. *(Optional)* To give the new section a custom accent color and icon, add `[data-section="<id>"]` tokens in `assets/css/styles.css` and an SVG path entry in `createSectionIconSvg()` inside `assets/js/app.js`.

## GitHub setup

1. Enable **GitHub Pages** serving from the `main` branch (`/`).
2. Add the **`GEMINI_API_KEY`** repository secret under **Settings → Secrets and variables → Actions** (keep prompts free of personal data).
3. Test the gather workflow manually:

```bash
gh workflow run gather.yml --ref main
```