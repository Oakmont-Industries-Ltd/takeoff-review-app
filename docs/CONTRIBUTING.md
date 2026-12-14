# Contributing

How to make a change to the takeoff review site, check it and get it live.

The [README](../README.md) is the map of the repo. How the site works is in [MAINTAINING.md](MAINTAINING.md).

## The one rule

This repo is public, and every push to `main` goes live. Never put job data in it. That means no real result files, no PDFs except the demo, no Excel files, no job, client or address names, and no credentials. The same goes for issues and pull requests.

## Make a branch

Work on a branch, not on `main`.

```
git switch -c my-change
```

Use Node 22, the version the deploy workflow uses. Install packages with `npm install`.

## Run the tests

```
npm test
```

All tests use invented data only. The tests also fail if an em dash, en dash or emoji appears in the app, the demo job, the README or the docs.

## Run the leak check

Build first, then check.

```
npm run build
```

```
npm run leak-check
```

It fails if `dist/`, the git history or the staged files hold a PDF other than the demo, an .xlsx file, a `result*.json` file, or a job, client or address name. See [Leak check](MAINTAINING.md#leak-check) for where the names come from.

The deploy workflow does not run the leak check, so run it before every push to `main`.

## The contract with the agents repo

The private takeoff agents repo (`oakmont-takeoffs`) writes the result file. This site reads it. The contract in that repo sets the file's format, and this site reads schema version 0.1.

- Never change the contract from this side alone. Change both sides together and release them at the same time.
- Bump `schema_version` when a change breaks old files.
- To bring in a new contract, copy it into `./contract/`, run `npm run sync-contract`, update `src/types.ts` to match, then run the tests and the build.

The full steps are in [The contract](MAINTAINING.md#the-contract).

## What happens on a push to main

The workflow in [.github/workflows/deploy.yml](../.github/workflows/deploy.yml) runs on every push to `main`:

1. It installs packages with `npm ci` on Node 22.
2. It runs `npm test`. If a test fails, nothing is published and the live site stays as it was.
3. It builds the site with the base path `/takeoff-review-app/`.
4. It publishes `dist/` to GitHub Pages.

The live site at https://oakmont-industries-ltd.github.io/takeoff-review-app/ updates a minute or two later. One deploy runs at a time. A newer push waits for the running one to finish.

## Before you merge

- `npm test` passes.
- `npm run leak-check` passes after a fresh `npm run build`.
- PM-facing text uses plain words, with no semicolons or long dashes. See [Rules for changes](MAINTAINING.md#rules-for-changes).
- Any doc you add is linked from the [README](../README.md).
