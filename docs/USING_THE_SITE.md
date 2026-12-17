# Using the takeoff review site

The full guide for Mike, or any PM, to every page and button of the takeoff review site.

Site: https://oakmont-industries-ltd.github.io/takeoff-review-app/

Files you open stay on your computer. Nothing is uploaded. The site only reads the files you pick and saves your progress into the job folder.

For what is in this repo, see the [README](../README.md).

## The short version

Open a job:

1. Open the site link in Chrome or Edge.
2. Click **Open job folder**.
3. Pick the job's folder, the one that holds `result.json`.
4. When the browser asks, let the site view the files and save changes.

Review and send:

1. Click **Start reviewing**.
2. For each flag, click **Answered**, **Needs RFI**, **Done** or **Skip**. The next flag opens by itself.
3. Open **RFIs** and click **Build RFI log**. The flags you marked Needs RFI are already ticked.
4. Open **Takeoff** and click **Export to Excel**.

Your work saves into the job folder as `review_progress.json` after every change. It loads by itself next time you open the folder.

Keys while reviewing: J next, K back, A answered, R needs RFI, D done, S skip, Esc close.

The rest of this guide adds the detail.

## Browsers

Use Chrome or Edge. Other browsers work, but only Chrome and Edge can save your progress into the job folder for you.

The first time you open the site, a short guide shows. Open it again any time with **How to use this** at the top right.

## Opening a job

**Open job folder** is on the **Overview** page. You can also drag the job folder onto the page.

The site finds these by itself:

- The newest takeoff result file in the folder. That is any file named `result` something `.json`.
- The drawing PDFs that result file names. It looks by name anywhere in the folder, then by page count if a file was renamed. It only asks you which file is which when it really can't tell.
- Your saved progress, `review_progress.json`, if you worked on this job before.

Some job folders also hold files the takeoff tools add. A folder without them opens the same as always.

- The building summary, `<job>_summary.json`. With it, a **Building** tab and a **Door tags** column on the Takeoff page appear.
- The sheet index, `drawings_by_sheet/_index.csv`. With it, the sheet number and title show next to page numbers on the drawing and in the flag panel. A page whose sheet could not be read says **Sheet not known**.
- The run status, `run_status.json`, while a takeoff is still running. If the folder has it and no result file yet, the Overview shows how many parts are done and lists the warnings. In Chrome and Edge it checks the folder again every 30 seconds and opens the job by itself when the results arrive. In other browsers, open the folder again later.

The Overview then says what it found in one line, such as "9 flags, 1 drawing set found".

If a drawing is not in the folder, the **Drawings** box lists it with a **Pick a PDF** button. Flags on that drawing still show, without the drawing.

To pick the files yourself, click **Pick the files one by one instead**. Once a job is open, the link is **Pick files instead**. Pick the result file and the drawing PDFs together by holding Ctrl (Cmd on a Mac).

To look around first, click **Try the demo job**. It is an invented job called Demo Tower.

## Reviewing flags

**Start reviewing** opens the most important open flag first. High severity comes first, then medium, then low. The drawing sits beside it, zoomed in on the flag's box so the room around it shows.

| Button | What it does |
| --- | --- |
| **Answered** | Opens a box to type your answer. Click **Save answer** or press Ctrl+Enter. |
| **Needs RFI** | Marks the flag for the RFI log. |
| **Done** | The flag is dealt with. |
| **Skip** | Leaves the flag open to come back to later. |

After each button, the next open flag opens by itself. The top of the panel shows how many are left, for example "146 of 188 left".

- **Back** goes to the flag you saw before.
- **Next** moves on without deciding.
- **Undo**, under the buttons, takes back your last choice.
- At the end, the page says so. If you skipped flags, click **Go through the open flags again**.
- When a flag has more than one box, the panel shows "Box 1 of 3". Use **Previous box** and **Next box**.

| Key | What it does |
| --- | --- |
| J | Next flag |
| K | Back to the flag before |
| A | Answered (type your answer) |
| R | Needs RFI |
| D | Done |
| S | Skip |
| Esc | Close the flag panel. On the Review page it also goes back to the Overview. |

## Sending RFIs and exporting the takeoff

An RFI (request for information) is a question to the architect. On **RFIs**, the flags you marked Needs RFI are already ticked. Tick any others you want to add.

**Build RFI log** downloads an Excel file with these columns: RFI number, flag number, sheet number, openings, question and status. The RFI number is left blank for you to fill in.

The flags on the log move to **RFI sent**. Click **Undo** if you built it too soon.

Flags marked Needs RFI or RFI sent always stay on the list. If the agents drafted no question for a flag, the Question column says *No question drafted yet*, and the Excel log uses the flag's title as the question.

On **Takeoff**, **Export to Excel** downloads the whole takeoff as an .xlsx file. A line under the page title says the file name. Both files go to your Downloads folder. If a file with the same name is already there, the browser adds a number to the new one, so nothing is overwritten.

## How your work is saved

- In Chrome and Edge, your work saves into the job folder as `review_progress.json` after every change. The top right says "Saved to job folder" with the time.
- Next time you open the job folder, your progress loads by itself. This works on any computer that can see the folder.
- After a refresh or the next day, the browser may ask again. Click **Allow saving to job folder** at the top right.
- In other browsers, the top right has a **Download progress file** button. A yellow reminder shows when you have changes not yet downloaded. Its close button (×) hides it until you close the browser tab.
- Move the downloaded `review_progress.json` into the job folder. It loads by itself next time you open the folder.
- Your work is also kept in this browser, so a refresh never loses it.
- If you try to close or refresh the tab before your latest changes are saved, the browser asks you to confirm. **Close this job** on the Overview asks too.
- The result file itself is never changed.

## The other pages

- **Flags** lists every flag, with the drawing beside it. Filter by severity, kind of issue, scope or status, or search the title and detail. Click a flag to open its panel.
- On the Overview, click the High, Medium or Low count to open **Flags** showing only that level.
- **Export this list to Excel** on the Flags page downloads the flags on screen, with your filters applied, to your Downloads folder. The columns are the same as the high priority file from the takeoff tools: flag number, problem, doors or items, sheets and the question for the architect. Where the AI gave no question, the cell says "No question from the AI. Decide or ask."
- The flag panel on every page has the same buttons. **Back to Open** takes the place of Skip. On the Flags page, move through the list with the Up and Down arrow keys, or J and K.
- **Drawings** shows the drawing on its own. Pick a sheet from the list at the top, or step through pages with the arrows. Click a flag box to open that flag.
- **Status board** shows every flag as a card in five columns: **Open**, **Answered**, **Needs RFI**, **RFI sent** and **Done**. Drag a card to another column, or use the **Move to** list on the card.
- **Load a progress file**, on the Status board, brings in a `review_progress.json` from somewhere else. If a flag was changed in both places, the newer change wins.
- **Takeoff** lists the takeoff lines by scope, with a carried total for each scope. Totals count carried lines only.
- On the Takeoff page, grey lines are **By others** and yellow lines are **To be confirmed**.
- On the Takeoff page, a blue flag mark with a number means the line has a flag. Click it to open the flag. Click the sheet to open the drawing on that page.
- When the job folder has a building summary, the Takeoff page has a **Door tags** column with the door tags each frame or door line covers. A line with no tags could not be matched to the summary for sure.
- **Building** shows only when the job folder has a building summary. It has four parts: **Summary** (parts of the building, totals and floors), **Tags by level**, **Door types by level** and **Unit types**. The check result from the summary is at the top.

## The drawing

- Each box is coloured by severity: red for high, amber for medium, grey for low. The flag number sits on its corner.
- The selected flag has a thicker box with a yellow fill and a dark outline. It flashes when it opens.
- A plain box with no number is part of the architect's drawing, not a flag.
- Highlights already saved in a PDF, like an estimator's, show too. Turn on **Hide markups** at the top right of the drawing to hide them. The flag boxes still show. The browser remembers the setting.
- Rest the pointer on a severity label to see what it means. High could change the price, so ask before pricing. Medium changes a detail and is worth checking. Low is a small mismatch to glance at.
- Zoom shows as **Fit**, **2x**, **4x**, **8x** and so on. Use the magnifying glasses or pick a level from the list. **Fit** shows the whole width of the sheet.
- When boxes sit on top of each other, a click shows a small list of the flags there. Click the one you want.
- Drag the drawing with the mouse to move around.
- On a window narrower than about 1100 pixels, the flag panel slides over the page. On the Status board this happens below about 1500 pixels, so all five columns fit. Close it with Esc or the X.
- A flag tagged **Not on drawing** has no box. You can still read it and decide what to do with it.

## For whoever runs the takeoff agents

The bottom of the Overview has two closed sections:

- **Run details** shows the result file name, kit version, model, and a **View trace** link when there is one.
- **Test scores (for checking the AI)** shows only when the result file has accuracy scores from an answer key. It is for checking the AI, not for reviewing the job. A normal job never shows it.

## Fixing problems

| Problem | What to do |
| --- | --- |
| A box is in the wrong place, or a flag looks wrong | Write down the flag number and sheet and take a screenshot. Send them to whoever runs the takeoff agents. The site only shows what is in the result file. |
| The drawing does not show | On the Overview, click **Pick a PDF** next to that drawing. Or open the job folder again. |
| The page is blank or stuck | Refresh the page. If that fails, click **Close this job** on the Overview and open the job folder again. Your work in the job folder is safe. |
| Your changes are gone | Open the job folder again and `review_progress.json` loads by itself. If the file is somewhere else, use **Load a progress file** on the Status board. |
| "There is no takeoff result file" | The folder has no `result.json`. Pick the job's own folder. |
| "This file can't be opened" | The result file is not in the format this site reads. Send the list on screen and the file to whoever runs the takeoff agents. |
