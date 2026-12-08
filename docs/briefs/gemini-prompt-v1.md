# Paste-ready prompt for Gemini (Antigravity)

Repo: ankitshah692/daily-brief (name pending Ankit's OK)
Branch: gemini/daily-brief-v1 (never push to main)

---

You are building v1 of "Morning Brief", my personal daily news web app.

Repo: ankitshah692/daily-brief
Read first: docs/briefs/daily-brief-v1.md (the full design brief). Follow it; where it gives you creative freedom (masthead mark, section icons, diagram theme, spacing details, archive page), make it beautiful.

Work on a new branch `gemini/daily-brief-v1`. Never push to main. Open a pull request to main when done.

Build:
1. Static site, no framework, no build step: index.html, archive.html, assets/css, assets/js, sw.js (network-first), manifest.webmanifest. Fonts: Newsreader + Inter from Google Fonts. Mermaid from a pinned CDN version, rendered client-side, themed for light and dark.
2. It reads `content/index.json` and `content/YYYY-MM-DD.json` (schema in brief section 4). Data source base URL is a single constant in assets/js/config.js, defaulting to the raw GitHub URL of the `content` branch, with a local override `?local=1` that reads `content-sample/`.
3. Put a realistic sample day in `content-sample/2026-12-08.json` and `content-sample/index.json` covering every section, with at least 3 Mermaid diagrams. Use clearly fake but believable items; no real personal data.
4. `scripts/gather_gemini.py` + `.github/workflows/gather.yml`: daily cron at 11:00 UTC plus workflow_dispatch; calls the Gemini API (google-genai, free-tier model with Google Search grounding) once per section using `prompts/gather_gemini.md` and `config/sections.yml`; writes `inbox/<date>/gemini.md` with source URLs. `scripts/fetch_feeds.py` reads `config/sources.yml` RSS feeds into `inbox/<date>/feeds.json`. Both commit to the `content` branch only. Key only from the `GEMINI_API_KEY` secret; never print it.
5. `config/watchlist.yml` with a starter list of ~20 AI / FDE voices and their non-X feeds (blog, Substack, GitHub, Bluesky RSS) where they exist. Do not scrape x.com.
6. README: how it works, how to run locally, how to add a section.

Do not: add a backend, a database, analytics, trackers, paid services, or any API key in code.

Done check (all must pass; list the results in the PR description with screenshots):
- Sample day renders all blocks at 390px and 1280px, light and dark (4 screenshots).
- Lighthouse mobile: Accessibility ≥ 95, Performance ≥ 90 (paste scores).
- All sample diagrams render in both themes; a broken diagram shows "diagram unavailable" instead of crashing.
- Missing day falls back to the newest day with a "late" banner; `?d=` links, Archive, Prev/Next all work.
- `gather.yml` passes via workflow_dispatch in under 3 minutes and writes both inbox files to the `content` branch; no secret in logs.
- `grep -ri "api_key\|@gmail" .` finds nothing sensitive.
- Footer shows a version number; service worker is network-first.

When done, reply with the PR link and the done-check results. Claude will review before anything merges.
