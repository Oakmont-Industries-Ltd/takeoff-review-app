# Takeoff review

This site is for Mike, or any PM, to check a takeoff run: its flags, drawings, takeoff and RFI log.

Files you open stay on your computer. Nothing is uploaded.

Site: https://oakmont-industries-ltd.github.io/takeoff-review-app/
It updates by itself a minute or two after each push to `main`.

## Open a job

1. Open the site link in Chrome or Edge.
2. Click **Open job folder**.
3. Pick the job's folder, the one that holds `result.json`.
4. When the browser asks, let the site view the files and save changes.

## Review and send

1. Click **Start reviewing**.
2. For each flag, click **Answered**, **Needs RFI**, **Done** or **Skip**. The next flag opens by itself.
3. Open **RFIs** and click **Build RFI log**. The flags you marked Needs RFI are already ticked.
4. Open **Takeoff** and click **Export to Excel**.

Your work saves into the job folder as `review_progress.json` after every change. It loads by itself next time you open the folder.

Keys while reviewing: J next, K back, A answered, R needs RFI, D done, S skip, Esc close.

## More help

- Click **How to use this** at the top right of the site.
- Full guide, other browsers and fixing problems: [docs/USING_THE_SITE.md](docs/USING_THE_SITE.md).
- For whoever looks after the site: [docs/MAINTAINING.md](docs/MAINTAINING.md).
