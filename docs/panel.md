# The panel, button by button

[← Back to the README](../README.md)

Everything the panel does: the steps of one use, every button, what each one uses for what
is selected, and what ends up on the board.

## Step by step

1. **Open the panel.** Click the extension's button on the right edge of the
   board.
2. **Write a flow.** The panel is small, so write on the board: press **Template** to drop
   a note with a ready-made online-shop checkout that uses every piece of
   the syntax, explained in `#` comment lines (they are ignored; delete them when done),
   and edit it there. Any note whose first line is `@builder` works the same.
   You can also press **Write flow** and type in the panel's text box (**Pull from
   selected note** fills it from a note; **← Back** returns to the buttons). **Syntax**
   shows a short reminder of how a flow is written. With nothing to use yet, the panel
   says how to start and puts these three buttons first.
   With flow notes, a scenario frame or a flow frame selected, the panel shows their
   scenario counts and flow check (several notes added up), updated as you edit a note;
   with nothing selected it counts the text box.
3. **Watch the numbers.** The line at the top says what the buttons will use. Each
   mode button carries its number of scenarios (`All 8`, `Pair 5`, `Each 5`). Problems
   found in the text (with their line) and in the flow fold under one line, such as
   "2 warnings"; click it to read them.
4. **Pick the mode** with those buttons (Pair is the default; the line under them says what
   the chosen one picks). Above 50 scenarios the warnings say so.
5. **Press a button.**
6. **Put the result down.** With **Place: By hand** (the default) an outline follows
   the pointer: click the board where it should go, or press Esc to cancel. Everything
   one press makes moves as one block, and the view stays where it is. While you hold it, choose
   **Auto** in the panel to place it at once; Esc also works with the panel focused. With **Place:
   Auto** the result goes into free space and the view flies to it.

The target line and the mode stay at the top of the panel, **Place** and the status
line at the bottom. Each table button has a **Copy** button beside it. A greyed out
button says in its tooltip what to select to use it.

| Button | Result |
| --- | --- |
| **Flow** | The flow diagram only |
| **Scenarios** | The scenario notes of the chosen mode, without the diagram |
| **Flow + Scenarios** | The flow diagram, then a frame of scenario notes whose header shows the counts of all three modes and how much of the flow the scenarios cover |
| **Scenario flow + steps** | Takes the place of **Flow + Scenarios** while scenario notes (or a decision table's column heads) are selected: the flow of each of those scenarios, and under it its test steps |
| **Scenario flow** | Beside it: just the flow of each selected scenario, without its test steps |
| **Flow per scenario** | The flow once, and under it one card with its own flow for each scenario of the chosen mode |
| **Test steps** | The test steps of each scenario, in order, as tables: one row per test step (step, choice, setup, test data, expected result) |
| **Flow checklist** | Every step and every choice of the whole flow as one table (step, choice, setup, test data, expected result, **Req**): a checklist of the flow itself, not of scenarios. It does not depend on the mode and has no limit on size. Its **Copy** button copies the same text without drawing it |
| **Decision table** | A decision table of the same scenarios: every step as a row, each scenario as a column, as boxes you can edit (up to 60 scenarios). See [Decision table](decision-table.md) |
| **Decision table (interactive)** | The same table as a page that scrolls and filters: click a step or a choice to see its scenarios. Best for a big flow |
| **Copy** beside Test steps | Copies those tables, or a selected table or decision table, as tab-separated text to the clipboard, ready to paste into a spreadsheet |
| **Copy** beside Decision table | Copies the decision table of the same scenarios, without drawing it and with no limit on scenarios: one long row of scenarios, so you can freeze the first two columns in the spreadsheet |

## What the buttons use

A selection on the board wins over the text left in the panel. The line at the top of
the panel says what the buttons will use, the **Test steps** and **Decision table** labels
follow it (they end with how many scenarios they use), and buttons that do not fit the
selection are greyed out. In the table below, "Copy" means all three Copy buttons.

| Selected on the board | Flow | Scenarios | Flow + Scenarios | Test steps / Decision table / Copy |
| --- | --- | --- | --- | --- |
| nothing, with a flow in the text box | on | on | on | all scenarios of the mode |
| nothing, text box empty | off | off | off | off |
| a scenario note (`TSS-…` / `TSN-…`) or a decision table's column head | off | off | replaced by **Scenario flow + steps** and **Scenario flow** | only the selected scenarios |
| a scenario frame | off | on (scenarios again, chosen mode) | off | all scenarios in the frame |
| a drawn flow frame | off | on (new scenarios) | on | scenarios of the chosen mode |
| a note that starts with `@builder` | on | on | on | its scenarios |
| a table or a decision table | off | off | off | the **Copy** beside Test steps (it reads **Copy table**) copies that table; the rest are off |

**Flow checklist** is on wherever **Test steps** is, but it always lists the whole flow: with
scenario notes, column heads or a scenario frame selected it takes the flow they came from,
not just those scenarios. A drawn flow frame works too.

**Only notes that start with `@builder` are read.** Any other note is left
alone, so the extension never spends time on notes that are not flows. (The text box
in the panel does not need the marker.)

## What is drawn

- With **Place: Auto**, new results are placed in free space: under the selected note,
  or in view if nothing is selected. If something is already there, the result moves
  down. With **By hand** they go where you click.
- Scenario notes are text boxes filled with a colour: green = happy path, pink = negative, orange = loop. Each is as tall as its text needs.
  They are ordered happy scenarios first, then negative, each by priority. IDs are
  `TSS-…` (success) and `TSN-…` (negative), running numbers from 001.
- Each scenario note is itself written in the flow syntax (`@builder`, a
  `@title TSS-001 · Happy · P1`, the steps and choices of that scenario with their
  `setup:` / `data:` / `expect:`), so it can be selected and read back.
- A lot of scenarios is laid out in more columns, so the frame stays about as wide as
  it is tall. There is no limit on the number of notes, but the panel warns when a
  mode makes more than 50.
- A table is one embedded page of the board. **Drawdy's canvas catches the mouse over
  embedded pages, so a table cannot be scrolled or clicked on the board**; it is
  drawn at its full height instead (worked out from the column widths, so there can
  be some empty space below it). Copy it with the **Copy** (beside Test steps) button.
- A decision table is the exception: it is made of ordinary boxes, so it can be edited
  on the board (see [Decision table](decision-table.md)).

## Notes

- The flow is kept in the `meta` of the drawn frame, so scenarios can be
  regenerated later by selecting that frame.
- Permissions: `dom` (the button and the window) and `scene` (reading the selection
  and drawing on the board).
- This version of Drawdy lets an extension have one toolbar button.
