# Takeoff review

This website shows the results of a takeoff run: the flags, the drawings with the flags marked on them, the triage board, the takeoff lines and the RFI log.

**Files you open stay on your computer. Nothing is uploaded.** The website only reads the files you pick. It never sends them anywhere.

## Open the site

Open the link you were given in Chrome or Edge. Save it as a bookmark.

The site works the same from any computer. Your work (the job you opened and your triage changes) is kept in that browser on that computer only.

## Open a job

A job is one `result.json` file plus the drawing PDFs it was made from. They are in the job's folder.

1. On the **Home** page, click **Pick files from this computer**.
2. Pick the `result.json` file and the drawing PDFs together. Hold Ctrl (or Cmd on a Mac) to pick more than one file. You can also drag them onto the page.
3. The page shows the job name, client, drawing set, run date and counts of flags.

If you just want to look around, click **Try the demo job**. It is an invented job called Demo Tower.

Good to know:

- If the result file has a problem, the page lists what is wrong in plain words. Send that list and the file to whoever runs the takeoff agents.
- The site remembers the last job when you refresh or come back later. If the drawings are very large, the browser may not keep them. The page then asks you to pick the PDF again. Your flags and changes are safe.
- If a PDF has a different name from the one in the result file, the page asks you which drawing it is.

## The Home page

- **Job details**: client, drawing set, run date, kit version and model. If there is a **View trace** link, it opens the technical record of the run. **Review flags** takes you to the flag list.
- **Open another job** sits at the bottom. You can also drag files onto it. **Close this job** is there too.
- **Flags**: counts by severity and by status. The counts include your triage changes.
- **Accuracy**: when the run was tested against an answer key, each scope has one row. It shows the item match, the quantity match, the rule-adjusted match when there is one, the differences the agent flagged and the ones it missed. "Not scored" means the run has no score of that kind for that scope. Hover over a scope to see which answer key was used. If the run was not tested, it says "Not tested against an answer key."

## Flags

The **Flags** page lists every flag: number, severity, title, status, and the scope and category under the title.

- Severity colours: **high is red**, **medium is orange**, **low is grey**.
- Use the boxes at the top to filter by severity, category, scope or status. Type in the search box to search the title and detail.
- Click a flag to open its panel on the right. The panel has the detail, the suggested RFI with a **Copy RFI text** button, the openings and the locations (sheet number, a short sheet title and the label). Hover over a location to see the full sheet title.
- A flag tagged **No position** has no box on the drawing. You can still read it and triage it.
- Use the Up and Down arrow keys to move through the list. Press Esc to close the flag panel.

## The drawing

On a wide screen the drawing shows next to the flag list. On a small screen, click **Show on drawing** in the flag panel. On a window narrower than about 1100 pixels, the flag panel slides over the page. Close it with Esc or the X.

- Clicking a flag opens the drawing on that page, zooms to the box and makes it flash.
- When a flag has several locations, the panel shows "1 of 3". Use **Next** and **Back** to step through them.
- Each box is coloured by severity (red for high, amber for medium, grey for low) with the flag number on its corner. The selected flag has a thicker box with a yellow fill and a dark outline. Click a box to open that flag.
- When boxes overlap, the list of flags there always opens inside the drawing area.
- When boxes sit on top of each other, a click shows a small list of the flags there. Click the one you want.
- Use the sheet list at the top to jump to a sheet. Long sheet titles are cut short. Hover to see the full title. Use the zoom in and zoom out buttons (the magnifying glasses) to zoom, and **Fit to width** to see the whole width again.
- Drag the drawing with the mouse to move around.

## The triage board

The **Triage board** has four columns: **Open**, **Answered by PM**, **RFI sent** and **Resolved**.

- Drag a card to another column to change its status. You can also use the **Move to** list on the card. It is grey until you point at the card.
- When you move a card to **Answered by PM**, the site asks for your answer. Your answer shows in the flag panel.
- **Show on drawing** on a card opens the drawing at that flag.
- The same filters as the flag list are at the top.

Your changes never change the result file. They are saved in this browser for this job and this run.

## Export your changes (and back them up)

The browser can lose saved data, for example when someone clears the browser history. So keep a copy.

- Click **Export changes** on the triage board. A small file downloads, named like `triage-changes_job_run_date.json`.
- **Once a week, move that file into your own folder for the job** (for example the job folder on the shared drive).
- A yellow reminder with an **Export changes** button shows at the top of the page whenever you have changes that you have not exported. On the triage board the reminder sits next to the board's own **Export changes** button instead.
- To bring changes back, for example on another computer, open the same job and click **Import changes** on the triage board. Pick the exported file. If a flag was changed in both places, the newer change wins.

## The takeoff

The **Takeoff** page lists the takeoff lines grouped by scope, with a carried total for each scope.

- Grey lines are **By others**. Yellow lines are **To be confirmed**. Totals count carried lines only.
- A blue flag mark with a number in the **Flags** column means the line has a flag. Click it to open the flag.
- Click the source sheet to open the drawing on that page.
- **Export to Excel** downloads the whole takeoff as an .xlsx file.

## Build an RFI log

1. Open the **RFI log** page. It lists the flags that have a suggested RFI and are not resolved.
2. Tick the ones you want to send.
3. Click **Build RFI log**. It shows how many flags are ticked. An Excel file downloads with these columns: RFI number (blank, for you to fill in), flag number, sheet number, openings, question and status.
4. The site then asks "Mark these as RFI sent?" Click **Yes** to move them to **RFI sent** on the triage board, or **No** to leave them.

## If something looks wrong

- **A box is in the wrong place, or a flag looks wrong**: write down the flag number and the sheet, take a screenshot, and send them to whoever runs the takeoff agents. The site only shows what is in the result file.
- **The drawing does not show**: go to **Home** and pick the PDF again.
- **The page is blank or stuck**: refresh the page. If that does not help, click **Close this job** on the Home page and open the job again. Export your changes first if you can.
- **Your triage changes are gone**: open the job, then **Import changes** with your latest exported file.
- **"No result.json was picked"**: you picked only PDFs. Pick the job's result.json together with its drawing PDFs.
- **"This file can't be opened"**: the result file does not match the format this site reads. Send the list on screen and the file to whoever runs the takeoff agents.

For whoever looks after the site next, see [docs/MAINTAINING.md](docs/MAINTAINING.md).
