# Maintaining the takeoff review site

This is for whoever looks after the site next. The user guide for the PM is the [README](../README.md).

## What it is

A static website. No backend, no login, no analytics, no fonts or scripts from other sites. Everything (including the pdf.js worker, fonts and character maps) is bundled into `dist/`. The PM opens a job's folder from their own computer, and nothing is uploaded. In Chrome and Edge the app saves the PM's progress back into that folder as `review_progress.json` (File System Access API). Other browsers get a download button instead.

The site is public on GitHub Pages, so **it must never contain job data**: no real result files, no PDFs other than the demo, no job, client or address names. See "Leak check" below.

## Stack

- Vite + React + TypeScript
- `react-router-dom` with **HashRouter**, so links work from any GitHub Pages sub-path
- `pdfjs-dist` to show PDFs. Large files are read in 1 MB pieces (`src/lib/pdf.ts`), and only the page on screen is drawn. When zoomed in, only the visible part is drawn sharp (`src/components/DrawingViewer.tsx`)
- `ajv` + `ajv-formats` to check every opened file against the contract schema
- SheetJS (`xlsx`), installed from the official SheetJS CDN tarball (the npm registry copy is old and not maintained), for the Excel exports
- `vitest` for tests

## Run it locally

Needs Node 20 or newer.

```
npm install
npm run dev
```

Then open the address it prints (usually http://localhost:5173).

In dev mode only, the Overview page has a **Load test job** button. It reads every `.json` and `.pdf` in `./data` (served by a small dev-server plugin in `vite.config.ts`, never part of the build). `./data` is gitignored. Put a real result file and its PDFs there to test with real data.

Other commands:

| Command | What it does |
| --- | --- |
| `npm test` | Runs the vitest tests |
| `npm run build` | Type checks, then builds the site into `dist/` |
| `npm run preview` | Serves `dist/` locally to check the build |
| `npm run demo-pdf` | Redraws the invented demo job (`public/demo/`) |
| `npm run sync-contract` | Copies the contract schema into `src/contract/` (see below) |
| `npm run leak-check` | Checks `dist/` and git history for job data |
| `npm audit` | Checks dependencies. Fix anything high or critical |

## Code map

| Where | What |
| --- | --- |
| `src/types.ts` | Types for the result file. Matches the contract schema field for field |
| `src/contract/takeoff_result.schema.json` | The schema the app checks files against |
| `src/lib/schema.ts` | Schema check and plain-word error messages |
| `src/lib/bbox.ts` | Box maths: bbox is `[x0, y0, x1, y1]` in PDF points, top-left origin, scaled by rendered width / page width |
| `src/lib/triage.ts` | The PM's changes: saved in localStorage under `oakmont-triage:<job id>:<run id>`, and as `review_progress.json` (same format as the old export file, so old files still load). Adds the app-only status `needs_rfi` |
| `src/lib/folder.ts` | Opening a job folder: newest `result*.json`, drawing PDFs by path, name or page count, `review_progress.json`, folder walkers and saving into the folder |
| `src/lib/filters.ts` | Flag filters, and the review order (high severity first, then by number) |
| `src/pages/ReviewPage.tsx` | The main flow: one flag at a time, moves on after each decision |
| `src/components/FlagPanel.tsx` | Flag detail with the Answered, Needs RFI, Done and Skip buttons and their shortcuts. Used on every page |
| `src/components/HelpDialog.tsx` | "How to use this": shows once on the first visit |
| `src/components/SaveStatus.tsx` | The one save control in the header |
| `scripts/ux-walkthrough.mjs` | Does the PM's three jobs on a real job folder like a first-time user, counts clicks, checks each step and takes screenshots |
| `src/lib/exports.ts` | Rows for the takeoff Excel and the RFI log |
| `src/lib/runinfo.ts` | Run panel text. Leaves out blank fields. Turns the scores list into one row per scope, whether a file gives one score per scope or one per scope and basis |
| `src/lib/sheets.ts` | Sheet labels: sheet number plus the title cut to about 40 characters |
| `src/components/Icons.tsx` | The only icons: flag, close, zoom in and zoom out |
| `scripts/screenshots.mjs` | Screenshots of every page plus an axe check (developer tool) |
| `src/lib/files.ts` | Matches picked PDFs to drawing files, and the messages for when a job can't be opened |
| `src/lib/idb.ts` | Keeps the last job and its PDFs in IndexedDB |
| `src/store.tsx` | App state |
| `src/pages/` | One file per page |
| `scripts/box_check.py` | Draws flag boxes on rendered pages with PyMuPDF, to check positions by eye |
| `scripts/leak-check.mjs` | Leak check |

The result file is never changed. The PM's changes are kept separately and applied on top when the job loads.

Statuses on screen are Open, Answered, Needs RFI, RFI sent and Done. Underneath they are the contract's `open`, `answered_by_pm`, `rfi_sent`, `resolved`, plus `needs_rfi`, which lives only in this app's progress file. Building the RFI log moves the flags on it to `rfi_sent`.

Zoom is kept in times the fit-to-width size (Fit, 2x, 4x, 8x and so on, up to 8 pixels per PDF point). Jumping to a flag picks the level nearest to the box taking up 15% of the view (`BOX_SHARE` in `DrawingViewer.tsx`).

## Tests

`npm test` covers bbox scaling, schema error messages, triage save, export and import, the Excel and RFI export rows, the run panel text, sheet labels, and a check that no long dash or emoji is in any UI text. Tests use only invented data.

To walk through the PM's three jobs on a real job folder (dev server running):

```
node scripts/ux-walkthrough.mjs /path/to/job-folder http://localhost:5173/ /tmp/ux/after
```

It prints the clicks for each job and a list of checks, and saves screenshots of every page at 1440x900 and 1280x800.

To check box positions on a real job by eye:

```
pip install pymupdf pillow
python3 scripts/box_check.py data/result.json data /tmp/box-check F046 F021
```

Then look at the PNGs in `/tmp/box-check/`.

## The contract

The result file format is set by the contract in the takeoff agents repo (`oakmont-takeoffs/contract`). This site reads **schema version 0.1**. The footer shows the app version and the contract version.

**A contract change happens on both sides together.** If the format changes, the agents (which write the file) and this site (which reads it) are updated and released at the same time, and `schema_version` is bumped when something breaks. Never change the contract from this side alone.

How the contract gets here:

- A full copy goes in `./contract/` on your computer. It is gitignored, because its notes, its example and one field description name a real job.
- `npm run sync-contract` copies the schema into `src/contract/` with only the `description` text removed. The validation rules stay exactly the same. A test checks this whenever `./contract/` is present.
- When the contract changes: copy the new contract into `./contract/`, run `npm run sync-contract`, update `src/types.ts` to match, then run the tests and the build.

There is a pending proposal in the contract (`CHANGE_PROPOSAL.md`) to add an "option" status for takeoff lines. It is not agreed. Until it is, option lines come as `scope_tbc` with an extra `option: true` field, and this site shows them as "To be confirmed".

## Deploying

The site is meant for GitHub Pages in Oakmont's GitHub group. It is not set up yet. To set it up:

1. Push this repo to the group.
2. Build with `npm ci && npm run build`. The base path defaults to `./`, which works from any sub-path. To set a fixed path instead, set `VITE_BASE_PATH`, for example `VITE_BASE_PATH=/takeoff-review/ npm run build`.
3. Run `npm run leak-check` and make sure it passes.
4. Publish the `dist/` folder to GitHub Pages (for example with the official "Deploy static content to Pages" GitHub Action, building on each push to `main`).

## Leak check

Run before every deploy:

```
npm run build
npm run leak-check
```

It fails on any PDF other than the demo, any .xlsx, any `result*.json`, or any job, client or address name, in `dist/`, in the git history or in staged files. The names come from the folder names in `~/Documents/oakmont-takeoffs/projects` and from `data/leak_terms.txt`, a list kept only on your computer (it is gitignored, so the names never get into the repo). Add one name per line. Start a line with `=` to match exact case only, for names that are also common words.

`.gitignore` already blocks `data/`, `*.pdf` (except the demo), `*.xlsx`, `*.xlsb`, `result*.json` and `.env`.

## Rules for changes

- Keep it static and simple. No backend, no outside scripts or fonts, no tracking.
- Everything the PM sees uses plain words. No semicolons or long dashes in the PM's docs or on screen.
- Never put real job data in the repo, the tests or the demo.

## Design rules

The look is set in one file, `src/styles.css`. Keep to its variables.

- Font: the system font stack only. Sizes: 12 px (badges, footer), 13 px (table detail), 14 px (body), 16 px (panel titles), 20 px (page titles). Nothing under 12 px.
- Spacing: 4, 8, 12, 16, 24 and 32 px only (`--s1` to `--s6`).
- Colour: greys, white and one accent blue. Severity colours appear in the severity badges and on the flag boxes on the drawing (`--marker-high`, `--marker-medium`, `--marker-low`). The selected box gets a yellow fill and a dark ring.
- Below 1100 px wide (1500 px on the Status board, which has five columns), the flag panel slides over the page instead of squeezing it (`src/lib/useWide.ts`). Esc or the close button shuts it.
- Every table row on a page has the same height. Long text is cut with "…" and shown in full on hover.
- One primary (blue) button per page. Rare or destructive actions use the quiet style.
- Icons: only flag, close and zoom, as inline SVGs in `src/components/Icons.tsx`. No icon library.
- No motion, except the flash on a selected box. No dark mode.
- `npm test` fails if an em dash, en dash or emoji appears in the app, the demo job or the docs.
- To check the look and contrast: start `npm run dev`, then run `node scripts/screenshots.mjs /tmp/design/now`. It saves screenshots of every page with the test job and runs an axe accessibility check (results in `axe.json`).
