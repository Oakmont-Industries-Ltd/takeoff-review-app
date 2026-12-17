# Maintaining the takeoff review site

How the site works and how to change it safely, for the next developer.

The PM's guide is [USING_THE_SITE.md](USING_THE_SITE.md). The [README](../README.md) is the map of the repo. How to make and ship a change is in [CONTRIBUTING.md](CONTRIBUTING.md).

## The one rule

The site is public on GitHub Pages, so it must **never contain job data**. That means no real result files, no PDFs except the demo, and no job, client or address names. Run the [leak check](#leak-check) before every deploy.

## What it is

- A static website. No backend, login, analytics, or fonts and scripts from other sites.
- Everything is bundled into `dist/`, including the pdf.js worker, fonts and character maps.
- The PM opens a job folder from their own computer. Nothing is uploaded.
- In Chrome and Edge, the PM's progress saves back into that folder as `review_progress.json` (File System Access API). Other browsers get a download button.

## Stack

- Vite, React and TypeScript.
- `react-router-dom` with HashRouter, so links work from any GitHub Pages sub-path.
- `pdfjs-dist` shows the PDFs. Large files are read in 1 MB pieces (`src/lib/pdf.ts`). Only the page on screen is drawn, and when zoomed in, only the visible part is drawn sharp (`src/components/DrawingViewer.tsx`).
- `ajv` and `ajv-formats` check every opened file against the contract schema.
- SheetJS (`xlsx`) makes the Excel exports. It is installed from the official SheetJS CDN tarball, because the npm registry copy is old and unmaintained.
- `vitest` runs the tests.

## Run it locally

You need Node 20 or newer.

```
npm install
```

```
npm run dev
```

Then open the address it prints, usually http://localhost:5173.

In dev mode only, the Overview page has a **Load test job** button. It reads every `.json` and `.pdf` in `./data`.

A small dev-server plugin in `vite.config.ts` serves those files. It is never part of the build. `./data` is gitignored, so put a real result file and its PDFs there to test with real data.

| Command | What it does |
| --- | --- |
| `npm test` | Runs the vitest tests |
| `npm run build` | Type checks, then builds the site into `dist/` |
| `npm run preview` | Serves `dist/` locally to check the build |
| `npm run demo-pdf` | Redraws the invented demo job in `public/demo/` |
| `npm run sync-contract` | Copies the contract schema into `src/contract/` (see [The contract](#the-contract)) |
| `npm run leak-check` | Checks `dist/` and the git history for job data |
| `npm audit` | Checks dependencies. Fix anything high or critical. |

## Code map

| Where | What |
| --- | --- |
| `src/types.ts` | Types for the result file. Matches the contract schema field for field. |
| `src/contract/takeoff_result.schema.json` | The schema the app checks files against |
| `src/lib/schema.ts` | Schema check and plain-word error messages |
| `src/lib/bbox.ts` | Box maths. A bbox is `[x0, y0, x1, y1]` in PDF points, top-left origin, scaled by rendered width / page width. |
| `src/lib/triage.ts` | The PM's changes. Saved in localStorage under `oakmont-triage:<job id>:<run id>`, and as `review_progress.json`. Adds the app-only status `needs_rfi`. |
| `src/lib/folder.ts` | Opening a job folder: newest `result*.json`, drawing PDFs by path, name or page count, `review_progress.json`, folder walkers, and saving into the folder |
| `src/lib/filters.ts` | Flag filters, and the review order (high severity first, then by number) |
| `src/lib/exports.ts` | Rows for the takeoff Excel, the RFI log and the flag list export, and the local date used in file names. The flag list columns follow `tools/high_priority.py` in the agents repo. Change both together. |
| `src/lib/runinfo.ts` | Run details text. Leaves out blank fields. Turns the scores list into one row per scope, from either score layout. |
| `src/lib/sheets.ts` | Sheet labels: sheet number plus the title cut to about 40 characters |
| `src/lib/files.ts` | Matches picked PDFs to drawing files, and the messages for when a job can't be opened |
| `src/lib/idb.ts` | Keeps the last job, its PDFs and its optional summary and sheet index in IndexedDB |
| `src/lib/extras.ts` | The optional files from the takeoff tools: `<job>_summary.json` (door tags per takeoff line, the Building tab) and `drawings_by_sheet/_index.csv` (sheet number and title per page). A folder without them opens as before. |
| `src/lib/runstatus.ts` | `run_status.json`: the progress screen shown while a run is going and there is no result file yet |
| `src/lib/markups.ts` | The Hide markups switch, remembered in localStorage. It renders pages with pdf.js annotations turned off. |
| `src/lib/building.ts` | Small pieces of the Building tab |
| `src/pages/BuildingPage.tsx` | The Building tab. Only shown when the job folder has a building summary. |
| `src/components/RunProgress.tsx` | The progress screen. Checks the folder again every 30 seconds when the browser can. |
| `src/store.tsx` | App state |
| `src/pages/` | One file per page |
| `src/pages/ReviewPage.tsx` | The main flow: one flag at a time, moving on after each decision |
| `src/components/FlagPanel.tsx` | Flag detail with the Answered, Needs RFI, Done and Skip buttons and their shortcuts. Used on every page. |
| `src/components/HelpDialog.tsx` | "How to use this". Shows once on the first visit. |
| `src/components/SaveStatus.tsx` | The one save control in the header |
| `src/components/Icons.tsx` | The only icons: flag, close, zoom in and zoom out |
| `scripts/ux-walkthrough.mjs` | Does the PM's three jobs on a real job folder like a first-time user. Counts clicks, checks each step, takes screenshots. |
| `scripts/screenshots.mjs` | Screenshots of every page plus an axe accessibility check |
| `scripts/box_check.py` | Draws flag boxes on rendered pages with PyMuPDF, to check positions by eye |
| `scripts/leak-check.mjs` | The leak check |

## How the data fits together

- The result file is never changed. The PM's changes are kept separately and applied on top when the job loads.
- `review_progress.json` uses the same format as the old "Export changes" file, so old files still load.
- The optional files from the takeoff tools never change how `result.json` or `review_progress.json` are read. Their formats are in the agents repo's `contract/README.md`, under "Optional files next to result.json". The door tags show only when the summary's `result_run` matches the open result file's run id.
- Statuses on screen are Open, Answered, Needs RFI, RFI sent and Done.
- Underneath they are the contract's `open`, `answered_by_pm`, `rfi_sent` and `resolved`, plus `needs_rfi`. `needs_rfi` lives only in this app's progress file.
- Building the RFI log moves the flags on it to `rfi_sent`.
- File names use the local date, never UTC, so an evening export gets that day's date.

Zoom is stored in times the fit-to-width size: Fit, 2x, 4x, 8x and so on, up to 8 pixels per PDF point. Jumping to a flag picks the level nearest to the box filling 15% of the view. That share is `BOX_SHARE` in `DrawingViewer.tsx`.

## Tests

`npm test` covers these. All tests use invented data only.

- bbox scaling and zoom
- schema error messages and the contract copy
- saving changes, export and import
- opening a folder, matching drawings, review order and undo
- the Excel and RFI export rows, and local dates in file names
- the flag list export rows, which match the agents repo's high priority file, and the severity filter the Overview counts set
- the run details text and sheet labels
- the optional summary, sheet index and run status files, the Hide markups setting and the severity tooltips
- no long dash or emoji in the app, the demo job or the docs

To walk through the PM's three jobs on a real job folder, start the dev server, then run:

```
node scripts/ux-walkthrough.mjs /path/to/job-folder http://localhost:5173/ /tmp/ux/after
```

It prints the clicks for each job and a list of checks. It saves screenshots of every page at 1440x900 and 1280x800.

To check box positions on a real job by eye:

1. Install the tools.

```
pip install pymupdf pillow
```

2. Draw the boxes.

```
python3 scripts/box_check.py data/result.json data /tmp/box-check F046 F021
```

3. Look at the PNGs in `/tmp/box-check/`.

## The contract

The contract in the takeoff agents repo (`oakmont-takeoffs/contract`) sets the result file format. This site reads **schema version 0.1**. The footer shows the app version and the format version.

Change the contract on both sides together. The agents write the file and this site reads it, so release both at the same time.

Bump `schema_version` when a change breaks old files. Never change the contract from this side alone.

How the contract gets here:

- A full copy lives in `./contract/` on your computer. It is gitignored, because its notes, example and one field description name a real job.
- `npm run sync-contract` copies the schema into `src/contract/` with only the `description` text removed. The validation rules stay exactly the same.
- A test checks that the two match whenever `./contract/` is present.

When the contract changes:

1. Copy the new contract into `./contract/`.
2. Run the sync.

```
npm run sync-contract
```

3. Update `src/types.ts` to match.
4. Run the tests and the build.

The contract has a pending proposal (`CHANGE_PROPOSAL.md`) to add an "option" status for takeoff lines. It is not agreed yet.

Until then, option lines come as `scope_tbc` with an extra `option: true` field. This site shows them as "To be confirmed".

## Deploying

The site is live on GitHub Pages at https://oakmont-industries-ltd.github.io/takeoff-review-app/.

The workflow in [.github/workflows/deploy.yml](../.github/workflows/deploy.yml) runs on every push to `main`, and can also be started by hand from the Actions tab. It:

1. Installs packages with `npm ci` on Node 22.
2. Runs `npm test`. If a test fails, nothing is published.
3. Builds with `VITE_BASE_PATH=/takeoff-review-app/`.
4. Publishes `dist/` to GitHub Pages.

The base path defaults to `./`, which works from any sub-path. The workflow sets a fixed one instead.

The workflow does not run the leak check. Run it yourself before every push.

```
npm run build
```

```
npm run leak-check
```

## Leak check

Run it before every deploy.

```
npm run build
```

```
npm run leak-check
```

It fails if `dist/`, the git history or the staged files hold any of these:

- a PDF other than the demo
- an .xlsx file
- a `result*.json` file
- a job, client or address name

The names come from two places:

- the folder names in `~/Documents/oakmont-takeoffs/projects`
- `data/leak_terms.txt`, a list kept only on your computer. It is gitignored, so the names never reach the repo.

Add one name per line to `data/leak_terms.txt`. For a name that is also a common word, start the line with `=` to match exact case only.

`.gitignore` already blocks `data/`, `*.pdf` (except the demo), `*.xlsx`, `*.xlsb`, `result*.json` and `.env`.

## Rules for changes

- Keep it static and simple. No backend, outside scripts, outside fonts or tracking.
- Everything the PM sees uses plain words. No semicolons or long dashes in the PM's docs or on screen.
- Never put real job data in the repo, the tests or the demo.

## Design rules

The look is set in one file, `src/styles.css`. Use its variables.

- Font: the system font stack only.
- Text sizes: 12 px (badges, footer), 13 px (table detail), 14 px (body), 16 px (panel titles), 20 px (page titles). Nothing under 12 px.
- Spacing: 4, 8, 12, 16, 24 and 32 px only (`--s1` to `--s6`).
- Colour: greys, white and one accent blue.
- Severity colours appear only in the severity badges and on the flag boxes (`--marker-high`, `--marker-medium`, `--marker-low`). The selected box gets a yellow fill and a dark ring.
- Below 1100 px wide, the flag panel slides over the page instead of squeezing it (`src/lib/useWide.ts`). Esc or the close button shuts it.
- The Status board has five columns, so its panel starts sliding over at 1500 px.
- Every table row on a page has the same height. Long text is cut with "…" and shown in full on hover.
- One primary (blue) button per page. Rare or destructive actions use the quiet style.
- Icons: only flag, close and zoom, as inline SVGs in `src/components/Icons.tsx`. No icon library.
- No motion except the flash on a selected box. No dark mode.
- `npm test` fails if an em dash, en dash or emoji appears in the app, the demo job or the docs.

To check the look and contrast:

1. Start the dev server.

```
npm run dev
```

2. Take the screenshots and run the axe check. The results go in `axe.json`.

```
node scripts/screenshots.mjs /tmp/design/now
```
