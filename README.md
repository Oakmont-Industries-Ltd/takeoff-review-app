# Takeoff review

This website shows the results of a takeoff run so you can check them: the flags, the drawings with the flags marked on them, the takeoff lines and the RFI log.

**Files you open stay on your computer. Nothing is uploaded.** The website only reads the files you pick, and saves your progress into the job folder on your computer. It never sends anything anywhere.

## Open the site

Open the link you were given in **Chrome or Edge** and save it as a bookmark. Other browsers work too, but only Chrome and Edge can save your progress into the job folder for you.

The first time you open the site, a short guide shows. You can open it again any time with **How to use this** at the top right.

## Your three jobs

1. Open a job.
2. Go through the flags one by one: see each one on the drawing and decide what to do with it.
3. Send out the RFIs and export the takeoff.

The **Overview** page shows these three steps with a button for each.

## 1. Open a job

1. On the **Overview** page, click **Open job folder**.
2. Pick the job's folder (the one that holds `result.json`) and click **Select folder**. You can also drag the folder onto the page.
3. Chrome or Edge asks to let the site view the files, then to let it save changes in that folder. Allow both. This is how your work gets saved.

The site finds everything by itself:

- The newest takeoff result file in the folder (any file named `result` something `.json`).
- The drawing PDFs that result names. It looks for them by name anywhere in the folder, and by page count if a file was renamed. It only asks you which file is which when it really can't tell.
- Your saved progress (`review_progress.json`), if you have worked on this job before.

The Overview then says what it found in one line, for example "Demo Tower: 9 flags, 1 drawing set found". If some drawings are not in the folder, the **Drawings** box lists them with a **Pick a PDF** button. Flags on those drawings still show, just without the drawing.

If you would rather pick the files yourself, click **Pick the files one by one instead** (or **Pick files instead** once a job is open). Pick the result file and the drawing PDFs together, holding Ctrl (Cmd on a Mac).

To look around first, click **Try the demo job**. It is an invented job called Demo Tower.

## 2. Review the flags

Click **Start reviewing** on the Overview (or open **Review** at the top). The most important open flag opens first: high severity, then medium, then low. The drawing sits beside it, zoomed in on the flag's box, with the room around it in view.

For each flag, read the detail and pick one of the four buttons:

| Button | What it does |
| --- | --- |
| **Answered** | Opens a box to type your answer. Click **Save answer** (or press Ctrl+Enter). |
| **Needs RFI** | Marks the flag for the RFI log. |
| **Done** | The flag is dealt with. |
| **Skip** | Leave it open and come back to it later. |

After each button, the next open flag opens by itself. The top of the panel shows how many are left, for example "146 of 188 left". **Back** goes to the flag you saw before, and **Next** moves on without deciding. If you click the wrong button, click **Undo** under the buttons.

When you get to the end, the page says so. If you skipped any flags, click **Go through the open flags again**.

Keyboard shortcuts while reviewing:

| Key | What it does |
| --- | --- |
| J | Next flag |
| K | Back to the flag before |
| A | Answered (type your answer) |
| R | Needs RFI |
| D | Done |
| S | Skip |
| Esc | Close (on the Review page, back to the Overview) |

When a flag has more than one box on the drawings, the panel shows "Box 1 of 3". Use **Previous box** and **Next box** to step through them.

## 3. Send the RFIs and export the takeoff

1. Open **RFIs**. The flags you marked **Needs RFI** are already ticked. Tick any others you want to add.
2. Click **Build RFI log**. An Excel file downloads with these columns: RFI number (blank, for you to fill in), flag number, sheet number, openings, question and status. The flags on it move to **RFI sent**. Click **Undo** if you built it too soon.
3. Open **Takeoff** and click **Export to Excel**. The whole takeoff downloads as an .xlsx file.

## Your work is saved for you

- **In Chrome and Edge**, your work is saved into the job folder as `review_progress.json` after every change. The top right says "Saved to job folder" with the time. Next time you open the job folder, your progress loads by itself, on any computer that can see the folder.
- After you refresh the page or come back the next day, the browser may ask again. Click **Allow saving to job folder** at the top right.
- **In other browsers**, the top right has a **Download progress file** button, and a yellow reminder shows when you have changes that are not downloaded. Click it and move the downloaded `review_progress.json` into the job folder. It loads by itself next time you open the folder.
- Your work is also kept in this browser, so a refresh never loses it.
- The result file itself is never changed.

## The other pages

- **Flags**: every flag in a list, with the drawing beside it. Filter by severity, category, scope or status, or search the title and detail. Click a flag to open its panel. The same four buttons are there (with **Back to Open** in place of Skip). Use the Up and Down arrow keys, or J and K, to move through the list.
- **Drawings**: the drawing on its own. Pick a sheet from the list at the top, or step through pages with the arrows. Click a flag box to open that flag.
- **Status board**: every flag as a card in five columns: **Open**, **Answered**, **Needs RFI**, **RFI sent** and **Done**. Drag a card to another column to change its status, or use the **Move to** list on the card. **Load a progress file** brings in a `review_progress.json` from somewhere else. If a flag was changed in both places, the newer change wins.
- **Takeoff**: the takeoff lines grouped by scope, with a carried total for each scope. Grey lines are **By others**. Yellow lines are **To be confirmed**. Totals count carried lines only. A blue flag mark with a number means the line has a flag. Click it to open the flag. Click the sheet to open the drawing on that page.

## On the drawing

- Each box is coloured by severity (red for high, amber for medium, grey for low) with the flag number on its corner. The selected flag has a thicker box with a yellow fill and a dark outline, and flashes when it opens.
- Zoom shows as **Fit**, **2x**, **4x**, **8x** and so on. Use the magnifying glasses or pick a level from the list. **Fit** shows the whole width of the sheet.
- When boxes sit on top of each other, a click shows a small list of the flags there. Click the one you want.
- Drag the drawing with the mouse to move around.
- On a window narrower than about 1100 pixels, the flag panel slides over the page. On the Status board it does this below about 1500 pixels, so all five columns fit. Close it with Esc or the X.
- A flag tagged **Not on drawing** has no box on the drawing. You can still read it and decide what to do with it.

## For whoever runs the takeoff agents

At the bottom of the Overview there are two closed sections:

- **Run details**: the result file name, kit version, model and a **View trace** link when there is one.
- **Test scores (for checking the agents)**: only shows when the result file has accuracy scores from an answer key. A normal job never shows it.

## If something looks wrong

- **A box is in the wrong place, or a flag looks wrong**: write down the flag number and the sheet, take a screenshot, and send them to whoever runs the takeoff agents. The site only shows what is in the result file.
- **The drawing does not show**: on the Overview, use **Pick a PDF** next to that drawing, or open the job folder again.
- **The page is blank or stuck**: refresh the page. If that does not help, click **Close this job** on the Overview and open the job folder again. Your work in the job folder is safe.
- **Your changes are gone**: open the job folder again. Your `review_progress.json` loads by itself. If it is somewhere else, use **Load a progress file** on the Status board.
- **"There is no takeoff result file"**: you picked a folder without a `result.json`. Pick the job's own folder.
- **"This file can't be opened"**: the result file does not match the format this site reads. Send the list on screen and the file to whoever runs the takeoff agents.

For whoever looks after the site next, see [docs/MAINTAINING.md](docs/MAINTAINING.md).
