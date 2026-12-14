# Takeoff review app

A website for Mike, or any PM, to check a takeoff run: its flags, drawings, takeoff and RFI log.

Live site: https://oakmont-industries-ltd.github.io/takeoff-review-app/

The site runs in the browser with no server. It is a static website with no backend and no login. Files you open stay on your computer. Nothing is uploaded.

This README is a map. The detail lives in the guides listed under [Start here](#start-here).

## Repository guide

| Folder | What it holds |
| --- | --- |
| `.github/` | The GitHub Actions workflow that builds and publishes the site |
| `docs/` | The guides for using and maintaining the site |
| `public/` | Files served as they are, including the invented demo job in `public/demo/` |
| `scripts/` | Helper scripts: the leak check, contract sync, demo PDF, screenshots and the UX walkthrough |
| `src/` | The app: pages, components, the contract schema copy and the library code |

These folders exist only on your computer and are never committed:

| Folder | What it holds |
| --- | --- |
| `contract/` | The full contract copy from the agents repo. It names a real job, so it stays local. |
| `data/` | Real result files and PDFs for local testing, and `leak_terms.txt` |
| `dist/` | The built site, made by `npm run build` |
| `node_modules/` | Installed packages |

## Quick start

Use Node 22. That is the version the deploy workflow uses (`node-version: 22`). `package.json` allows Node 20 or newer.

```
npm install
```

```
npm run dev
```

Then open the address it prints, usually http://localhost:5173.

Before you push, run the tests and the leak check.

```
npm test
```

```
npm run build
```

```
npm run leak-check
```

## Start here

Using the site

- [docs/USING_THE_SITE.md](docs/USING_THE_SITE.md): the PM's guide to opening a job, reviewing flags, RFIs, exports and fixing problems.

Maintaining

- [docs/MAINTAINING.md](docs/MAINTAINING.md): how the site works, the code map, tests, the contract, deploying and the leak check.
- [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md): how to make a change, check it and get it live.

## Related systems

The takeoff agents repo (`Oakmont-Industries-Ltd/oakmont-takeoff-agents`) is private. The agents there write the result file that this site reads. The two repos share a contract that sets that file's format. This site reads schema version 0.1. See [The contract](docs/MAINTAINING.md#the-contract) for how the two stay in step.

## Deployment

GitHub Actions publishes the site to GitHub Pages. The workflow is [.github/workflows/deploy.yml](.github/workflows/deploy.yml).

On every push to `main` it does these steps:

1. Installs packages with `npm ci` on Node 22.
2. Runs `npm test`. If a test fails, nothing is published.
3. Builds the site with `npm run build`, with the base path set to `/takeoff-review-app/`.
4. Publishes `dist/` to GitHub Pages.

The live site updates a minute or two after the push. One deploy runs at a time. A newer push waits for the running one to finish.

The workflow does not run the leak check, so run it yourself before every push.

## Project ownership

The site belongs to Oakmont Industries Ltd. and lives in the Oakmont-Industries-Ltd GitHub organization. It is maintained by whoever looks after the takeoff tools for Oakmont. Changes so far are by jumiknows.

This repo is public. Job files, results and credentials never go in this repo or its issues. That means no real result files, no PDFs except the demo, no Excel files, no job, client or address names, and no keys or passwords. To report a problem with a real job, send the details privately to whoever runs the takeoff agents.

## About

Built with Vite, React and TypeScript. It shows PDFs with pdf.js, checks every opened file against the contract schema with ajv, and makes Excel exports with SheetJS. All tests and the demo job use invented data only.
