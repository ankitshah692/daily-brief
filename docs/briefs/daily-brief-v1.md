# Brief: "Morning Brief" — Ankit's personal daily news web app (v1)

Owner: Ankit (approves) · Design + review + daily collation: Claude · Build: Gemini in Antigravity
Status: design, 2026-12-08. Working name "Morning Brief" (private, personal app; no store listing, so no name clearance needed unless it goes public).

## 1. Goal

Every morning (by 7:00 AM Central), one calm, beautiful page tells Ankit what he likes and what he needs to know, in about 5 minutes. Short bullets with one plain line each, every item linked to a source, and a small diagram for anything technical.

Not a goal: a feed, endless scroll, notifications, comments, or accounts.

## 2. Sections (v1)

| # | Section | Size | Cadence | Main free sources |
|---|---------|------|---------|-------------------|
| 0 | **Top 3 today** | 3 one-liners across all sections | daily | collated |
| 1 | **AI: latest and greatest** | 5-8 bullets. Each: headline, one line "what it is", one line "use it for" (enterprise or with my agents), tag (Model / Feature / Framework / Tool / Research) | daily | Official blogs (Anthropic, OpenAI, Google, Meta, Mistral), Hacker News front page, GitHub trending, Simon Willison, Latent Space, Ben's Bites; curated X list (see §6) |
| 2 | **FDE corner** (Forward Deployed Engineer) | 1 "skill of the day" + 1 real example (case study, job post pattern, talk) + 1 "try this week" | daily | Pragmatic Engineer, a16z, Palantir/OpenAI/Anthropic FDE posts and job pages, YouTube talks |
| 3 | **India: government** | max 3 bullets (schemes, policies, decisions that affect NRIs / families) | daily | PIB (pib.gov.in RSS), The Hindu / Indian Express national RSS |
| 4 | **Indian cricket** | max 3 bullets (results, squad news, next match) | daily | ESPNcricinfo, BCCI |
| 5 | **Kiaan corner** | 1 at-home activity (materials, 20-45 min, what he learns) + 1 class/program idea, Austin-area or online, age ~6 | daily (activity), weekly (class idea) | Web search; Austin library/parks programs; PBS Kids, Khan Academy Kids, Scratch Jr. |
| 6 | **Property watch** | up to 5 shop listings, Ahmedabad / Banswara / Mumbai, ₹1-1.5 cr, links only, "verify on portal" label | **weekly (Sunday)** | Search results that point at 99acres / MagicBricks / Housing / NoBroker listing pages; bank e-auctions (baanknet / IBAPI); Gujarat & MahaRERA for project checks |

### Suggested extras (Ankit decides)
- **US immigration and visa watch** (max 2 bullets, only when something changed: H-1B, green card bulletin, USCIS rules). High value, low noise. Sources: USCIS newsroom, State Dept visa bulletin.
- **One thing to try today**: a single action card at the top, picked from AI or FDE (e.g. "Set up X in Claude Code in 10 minutes").
- **Money pulse** (optional, later): 3 lines from the existing stock scan repo, not new research.

### Merges / cuts recommended
- Merge FDE learning ideas into the AI section's "use it for" lines when they overlap; FDE corner keeps only role/career/practice items. Avoids saying the same news twice.
- Property goes weekly: listings do not change daily and verified data is scarce (see §6).

## 3. Experience and visual design

**Feel:** a quiet, premium morning paper. Calm, warm, lots of air. Think a well-set print magazine, not a dashboard.

**Typography (Google Fonts, free)**
- Headlines: **Newsreader** (serif, editorial), 600, optical size on. H1 date line 40/44 desktop, 32/36 mobile.
- Body bullets: **Newsreader** 400 at 19px (mobile 18px), line-height 1.6, max width 66ch.
- Labels, tags, meta: **Inter** 500, 13px, letter-spacing 0.02em, small caps feel.
- Numbers (scores, dates): Inter tabular figures.

**Color**
- Light (default 5 AM-6 PM): paper `#FAF7F2`, ink `#1F1B16`, muted `#6B6358`, rule `#E7E0D5`.
- Dark (auto via `prefers-color-scheme`, plus toggle): `#14130F` bg, `#ECE6DC` text.
- One accent per section, used only on the section label and left rule: AI `#3B5BDB` (indigo), FDE `#0C8599` (teal), India `#E8590C` (saffron), Cricket `#2B8A3E` (green), Kiaan `#AE3EC9` (violet), Property `#A0522D` (brick). Check all against WCAG AA on both themes.

**Layout (mobile first; Ankit reads on iPhone)**
```
┌───────────────────────────────┐
│ MORNING BRIEF   Tue · 8 Dec   │  masthead, sticky, thin
│ 5 min read · updated 6:42 AM  │
├───────────────────────────────┤
│ TOP 3 TODAY                   │  big type, 3 numbered lines
│ 1 …   2 …   3 …               │
├───────────────────────────────┤
│ ▍AI  · 7                      │  section label + count
│ • Headline (bold)             │
│   What it is — one line       │
│   Use it for — one line       │
│   [Model] source ↗  ▸ diagram │  diagram expands inline
│ …                             │
├───────────────────────────────┤
│ ▍FDE corner …                 │
│ ▍India · ▍Cricket (side by    │  two columns on ≥900px
│   side on desktop)            │
│ ▍Kiaan corner                 │  activity card with materials
│ ▍Property watch (Sundays)     │
├───────────────────────────────┤
│ ← Yesterday    Archive    →   │
└───────────────────────────────┘
```
- Section chips under the masthead jump to each section (horizontal scroll on mobile).
- "Read" state: tapping a bullet's checkbox dims it (stored in localStorage only).
- Archive page: list of dates, newest first; each day is its own URL `/?d=2026-12-08`.
- Empty or failed day: friendly card "Today's brief is late — here's yesterday's", never a blank page.
- Diagrams: Mermaid text in the data, rendered client-side; collapsed by default behind "▸ diagram", themed to match light/dark. Every technical AI/FDE item should carry one (flow, layers, or before/after).
- Motion: none beyond a 150 ms fade on expand. Respect `prefers-reduced-motion`.
- Installable PWA (home-screen icon), network-first service worker (lesson from Counter Card: phones must get fixes).
- Accessibility: semantic headings per section, real links, 44px tap targets, AA contrast.

Gemini has creative freedom on: the masthead mark, section icons, the diagram theme, micro-details of spacing and the archive page, as long as the type scale, palette rules and "calm paper" feel hold.

## 4. Data contract (what the page reads)

One file per day: `content/YYYY-MM-DD.json`, plus `content/index.json` (list of dates, newest first). The site is static and only reads these.

```json
{
  "date": "2026-12-08",
  "generated_at": "2026-12-08T12:42:00Z",
  "read_minutes": 5,
  "top3": [{ "text": "…", "section": "ai" }],
  "sections": [
    {
      "id": "ai",
      "title": "AI: latest and greatest",
      "items": [
        {
          "headline": "…",
          "what": "One plain line.",
          "use": "One line: how Ankit can use it (enterprise / with agents). Optional.",
          "tag": "Model",
          "sources": [{ "name": "Anthropic blog", "url": "https://…" }],
          "via": "web | x | official | gemini | claude",
          "diagram": "flowchart LR; A-->B",
          "extra": {}
        }
      ]
    }
  ]
}
```
- `extra` per section: Kiaan `{ "materials": [], "minutes": 30, "learns": "…" }`; Property `{ "city": "", "price_inr": "", "area_sqft": "", "verify": true }`.
- Unknown section ids render with a neutral style (so new sections need no code change).

## 5. Daily pipeline ($0)

```mermaid
flowchart LR
  subgraph GH["GitHub Actions (free on public repo / 2,000 min on private)"]
    A["05:00 CT cron<br/>gather_gemini.py"] -->|Gemini API free tier<br/>+ Google Search grounding| B["inbox/DATE/gemini.md"]
    A2["RSS fetch<br/>(PIB, Cricinfo, AI blogs, HN)"] --> B2["inbox/DATE/feeds.json"]
  end
  subgraph CL["Claude scheduled run (Claude Pro)"]
    C["06:15 CT trigger"] --> D["Own web research<br/>per section"]
    B --> E
    B2 --> E
    D --> E["Collate: dedupe, verify links,<br/>rank, write one-liners, diagrams"]
    E --> F["content/DATE.json<br/>+ index.json"]
  end
  F -->|push to content branch| G["Static site<br/>(Pages)"]
  G --> H["Ankit's iPhone 7:00 CT"]
```

Steps:
1. **05:00 CT — Gemini gathers.** A GitHub Actions cron runs `scripts/gather_gemini.py`: one Gemini API call per section with Google Search grounding, prompt = section rules in §2, output markdown with source URLs to `inbox/YYYY-MM-DD/gemini.md`. Same job pulls RSS feeds into `inbox/YYYY-MM-DD/feeds.json`. API key lives only in repo Secrets (`GEMINI_API_KEY`), never in code or logs.
2. **06:15 CT — Claude gathers and collates.** A Claude scheduled trigger reads both inbox files, does its own research, then writes the final `content/YYYY-MM-DD.json`: merges duplicates, opens every link to check it is live and says what the bullet claims, drops anything unverified, enforces the section limits, writes Mermaid diagrams for technical items, picks Top 3. Prompt lives in `prompts/collate.md` (Claude writes it).
3. **Publish.** Claude pushes only the JSON to the `content` branch. The site (from `main`) fetches today's JSON from that branch, so daily runs never touch code on `main`.
4. **Fallbacks.** If Gemini's file is missing, Claude collates alone. If Claude's run fails, a 06:45 Action publishes a "raw" day from Gemini + feeds with a "not reviewed" badge.

Why this split: Gemini is good at broad, fresh, search-grounded sweeps; Claude is the editor who verifies and writes for Ankit. One editor keeps the voice consistent.

## 6. Honest limits

- **X / Twitter:** scraping X breaks its Terms, and the official API has no free read tier (pay per post read, about $0.005 each, per docs.x.com). Nitter-style RSS bridges are mostly dead and unreliable. Free options, in order of value:
  1. **Curated people, not the platform:** keep `config/watchlist.yml` of ~20 AI/FDE voices. Most of them also post on a blog, newsletter, Substack, GitHub or Bluesky with RSS; pull those.
  2. **Search-grounded sweep:** Gemini (and Claude) search "site:x.com <name> <topic>" for the past day. Catches widely shared posts, misses many.
  3. **"Nuggets" button for Ankit:** when he sees a gem on X, Share → email it to himself with subject starting `NUGGET`; Claude's run picks those up and explains them next morning.
  4. Paid X API: not allowed under the no-spend rule.
- **Property listings:** 99acres, MagicBricks, Housing and NoBroker have no free public API, and their terms forbid scraping. Search engines index some listing pages, so the weekly run can surface links, but prices and availability go stale fast, and Banswara has very few online listings. Show links only, tagged "verify on portal", never as facts. Bank e-auction sites (public) and RERA lookups are the most reliable free additions.
- **Gemini API free tier:** limits change and are set per project; check AI Studio's rate-limit page. Free-tier prompts may be used by Google to improve products; fine for public news, so never send personal data in the gather prompts.
- **Privacy:** the page mentions Kiaan and a property budget. If the site is public, keep the son's name and the budget out of the published JSON, or host it private (see repo decision).
- **Accuracy:** AI news moves fast and rumours spread on X. Each bullet needs a source link; "rumour" items get a tag or are dropped.

## 7. Repo layout (target)

```
/index.html, /archive.html, /assets/{css,js,fonts?,icons}
/sw.js, /manifest.webmanifest
/content/            ← on branch `content` only (plus sample in main: content-sample/)
/inbox/              ← on branch `content`
/scripts/gather_gemini.py, /scripts/fetch_feeds.py
/config/sources.yml, /config/watchlist.yml, /config/sections.yml
/prompts/gather_gemini.md, /prompts/collate.md
/.github/workflows/gather.yml
/docs/briefs/daily-brief-v1.md   ← this file
```
No framework and no build step for the site (plain HTML/CSS/JS + Mermaid from a CDN pinned version). Python stdlib + `google-genai` for the gather script.

## 8. Done checks (v1)

1. Opening the site with `content-sample/2026-12-08.json` shows all 7 blocks (Top 3 + 6 sections) correctly on iPhone width (390px) and desktop (1280px), light and dark.
2. Lighthouse (mobile): Accessibility ≥ 95, Performance ≥ 90.
3. Every diagram in the sample renders in both themes; a broken Mermaid string shows a small "diagram unavailable" note, not a crash.
4. Missing today's file → falls back to newest in `index.json` with a "late" banner.
5. `?d=YYYY-MM-DD` and the Archive page work; Prev/Next work.
6. `gather.yml` runs on `workflow_dispatch`, writes `inbox/<date>/gemini.md` and `feeds.json` to the `content` branch, and finishes in under 3 minutes; no secret appears in logs.
7. No API key, email, or personal data anywhere in the repo.
8. Service worker is network-first; footer shows a version number.
