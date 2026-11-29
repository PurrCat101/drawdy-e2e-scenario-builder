# Decision table

[← Back to the README](../README.md)

![The interactive decision table of the starter template in Pair mode](images/decision-table-interactive.png)

**Decision table (interactive)** draws the same table as a page that scrolls and filters:
the step and choice columns stay in view, **All**, **Pair** and **Each** switch the mode,
**Happy** and **Negative** show one kind, and a click on a step or a choice keeps only the
scenarios that take it. Use it for a big flow (up to 1,000 scenarios a mode) or to answer
"which scenarios go through this?". The rest of this page is the table of boxes.

The **Decision table** button turns the scenarios of the chosen mode into a decision
table: the steps of the flow are the rows and each scenario is a column. It takes the
same scenarios as **Test steps**, so select a scenario frame, some scenario notes, a
`@builder` note or a flow frame, or write the flow in the text box.

For this flow, in the Each-Choice mode:

```
@builder
1. Sign in
   - ok
   - failed -> end
2. Pick an item
   - shirt
   - shoes
   - sold out -> loop to step 2 [negative]
3. Pay
   - paid
   - declined -> end
```

the decision table is:

| Step | Choice | TSS-001 | TSS-002 | TSN-001 | TSN-002 |
| --- | --- | --- | --- | --- | --- |
| | | **Success** | | **Negative** | |
| 1. Sign in | ok | X | X | X | |
| | failed | | | | X |
| 2. Pick an item | shirt | | X | X | |
| | shoes | X | | | |
| | sold out | X | | | |
| 3. Pay | paid | X | X | | |
| | declined | | | X | |

How to read it:

- **Rows.** Every step of the flow, in order, with its choices in the Choice
  column. A step without choices has nothing in that column: it gets an X when the
  scenario passes it.
- **Columns.** The scenarios of the mode, Happy ones first under a green **Success** bar
  (they complete the flow, even through a `[negative]` choice), then the Negative ones
  under a red **Negative** bar (they end at a `-> end`). Each column is headed by the
  scenario's ID, the same one the scenario note of that mode shows (see
  [Scenario IDs](modes.md#scenario-ids)), so a column is found on the board by its ID and traces
  back to its note and its test steps.
- **X.** The scenario takes that choice (or passes that step). A loop marks every choice it takes at the step
  (here `TSS-001` takes `shoes` and then `sold out`). A scenario that never
  reaches a step has no X for it.
- **Boxes.** The table is made of ordinary boxes on the board, not an embedded page, so
  you can move them, add a column, or add a note for a combination the requirement does
  not cover.

A frame holds up to 10 scenarios; more are drawn in more frames, one under the other. A
decision table is drawn for at most 60 scenarios: pick Pair or Each for a bigger flow,
or press the **Copy** button beside **Decision table** to get it as text for a spreadsheet with no limit.
A flow with no step that has two or more choices is still drawn and copied, with a
warning that there is nothing to decide.

**Copies.** You can copy a scenario note and edit it. The extension uses what it stored
on a note only while the note still says the same scenario; once you change its steps or
its ID, or move it out of its frame, it is read from its text like a note you typed. A
column head that you rename or move to another table asks for the table to be drawn
again. Buttons used on a whole frame work from the flow the frame was drawn from, not
from edits made inside it.

**From a column head to its test steps.** Select a column head (`TSS-001`) and use it like
a scenario note: **Flow** draws that scenario's flow and its test steps, **Test steps** and
**Copy** (beside Test steps) give them, and **Decision table** draws a table of just the selected
heads (hold Shift to select several). The table keeps its own copy of the flow and of the
mode, so this works after you edit the note you wrote the flow in, and when you drew two
tables from two notes: each head goes back to the flow *its* table was made from. That is
also why the same ID in two modes is not a problem: `TSS-003` of Each and `TSS-003` of
Pair are two scenarios, and each head knows which. A table drawn by an earlier version has
no copy of the flow: its heads say so, and the table has to be drawn again.

Select a decision table and press **Copy** (beside Test steps) to copy it for a spreadsheet: the same
rows, with the scenario IDs as the column heads and a Group row under them.

The **Copy** button beside **Decision table** gives that text straight from the flow, a scenario frame or selected
scenario notes, without drawing anything. Past 60 scenarios (All Paths of a big flow) it
is the way to get the table: paste it into a spreadsheet and freeze the first two columns
(Step, Choice) so the scenarios scroll sideways.
