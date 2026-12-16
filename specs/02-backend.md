# 02 · Backend (the driver)

The driver is the extension's code that Drawdy runs (`src/index.ts`, built to
`main.js`; code layout below). It talks to Drawdy through commands and to the panel through messages.
There is no server: nothing leaves the user's browser.

## Lifecycle

- **DRV-01** Manifest: id `purrcat101.e2e-scenario-builder`, permissions `dom` (the
  toolbar button and the window) and `scene` (reading the selection and drawing).
  No other permission may be added without a spec change.
- **DRV-02** On activate: subscribe to the toolbar button, the theme, webview
  messages and selection changes (DRV-46); add one toolbar button (this Drawdy version allows one per extension);
  reset all per-session state (DRV-42, DRV-43).
- **DRV-03** The toolbar button opens the panel (`command:webview:create`, which has
  no size option). If it cannot, a note on the board says why and names the
  permissions to allow.
- **DRV-04** The panel page gets Drawdy's theme as CSS variables at creation, and a
  `theme` message when the theme changes.

## Messages

- **DRV-10** Panel → driver:

  | Message | Fields | Meaning |
  | --- | --- | --- |
  | `ready` | | the page loaded |
  | `preview` | `text` | count the paste box text |
  | `target` | | what is selected? (polled every 1.2 s) |
  | `pull` | | send me the selected `@builder` note's text |
  | `template` | `id`, `place` | drop a starter note |
  | `place` | `how` (`auto` or `cancel`) | what to do with the held block (DRV-73, DRV-74) |
  | `action` | `action`, `text`, `mode`, `place` (`hand` or `auto`, DRV-70) | a button: `flow`, `scenarios`, `board` (Flow + Scenarios), `table` (Test steps), `stepslist` (Steps list), `decision`, `decisionhtml` (the interactive decision table, DRV-78), `copy` (copy the test steps or a selected table), `copydecision` (copy the decision table), `copysteps` (copy the steps list), `gherkin` (UI-73), `regenerate` (with `token` to confirm, DRV-83) |
  | `cancelCopy` | | end the running copy worker (DRV-81) |

- **DRV-11** Driver → panel:

  | Message | Fields | Meaning |
  | --- | --- | --- |
  | `counts` | `counts` {all, pair, min} or null, `steps`, `capped` (past the limit, UI-46), `issues`, `ms`, `from` ("note", "notes", "frame", or absent: the paste box) | the counts and issues to show |
  | `counting` | | the selected note is changing; counts will follow |
  | `recount` | | the note was unselected; count your paste box again |
  | `target` | `kind`, `n`, `linked`?, `frameId`? | the selection (UI-30); `linked` is the state of a linked frame (DRV-82) |
  | `review` | `text`, `token` | what Regenerate would change (DRV-83) |
  | `progress` | `text`, `cancel`? | how far a press is; `cancel`: it can be cancelled |
  | `fill` | `text` | the selected note's text, for the paste box |
  | `status` | `text`, `bad` | a line for the status bar |
  | `clip` | `text`, `scenarios`, `what`?, `warning`? | text to copy to the clipboard; `warning` is said after "Copied …" |
  | `theme` | `css` | new theme variables |
  | `placing` | `on` | a block is held, or no longer (DRV-71, DRV-76) |

- **DRV-12** Unknown messages are ignored.

## Drawdy commands used

- **DRV-15** Only these: `command:scene:get-current-selected-drawdy-elements`,
  `command:scene:get-drawdy-elements`, `command:scene:add-drawdy-elements`,
  `command:scene:update-drawdy-elements`, `command:scene:remove-drawdy-elements` (only for
  DRV-83), `command:camera:get-viewport-rect`,
  `command:camera:fly-to-elements`, `command:dom:create-action-button`,
  `command:webview:create`, `command:webview:post-message`,
  `command:scene:create-drawdy-preview-elements`,
  `command:scene:update-drawdy-preview-elements`,
  `command:scene:delete-drawdy-preview-elements`, `command:subscription:remove`, and
  the subscriptions `dom:element-clicked`, `dom:theme-changed`, `webview:message`,
  and only while a block is held (DRV-71): `scene:pointer-position`, `scene:click`,
  `scene:pointer`, `keyboard:control-keys`; and `scene:drawdy-element-selection`
  (DRV-46). None needs a permission beyond DRV-01.

## Placing what a button draws

Code: `src/placement.ts`.

- **DRV-70** Every press that draws (and the starter note) says where with `place`:
  `hand` (the panel's default, UI-60) or `auto`. A message without it is `auto`.
  `auto` draws at once into free space and flies there (OUT-01, OUT-02).
- **DRV-71** `hand`: nothing is added to the board and the camera does not move. All
  the drawings of the press are held as one block, stacked top to bottom with 100
  units between them, whatever is on the board. One outline the size of the block, a
  preview element that is never saved on the board and reads "Click to place · Esc to
  cancel", follows the pointer with its top left corner. The status says to click the
  board, and the panel gets `placing` on. Error notes of a drawing that failed are not held.
  A press with nothing to hold (an error, a copy) behaves as in `auto`.
- **DRV-72** A click on the board draws the block with its top left corner at the
  click, keeping the drawings' places relative to each other: `scene:click`, or a
  pointer down and up that moved at most 5 screen pixels (a longer move is a drag and
  places nothing). One click places the block once. The status is the one the button
  gives in `auto`, or "Could not draw: …".
- **DRV-73** Esc on the board, or Esc in the panel (`place` with `how: "cancel"`, UI-61),
  draws nothing: "Cancelled: nothing was drawn".
- **DRV-74** Choosing Auto in the panel while a block is held (`how: "auto"`, UI-61) draws the block in free
  space, from where it was made (OUT-01), without moving the camera. The same happens
  at once when the outline cannot be created.
- **DRV-75** Pressing any button while a block is held drops that block first.
- **DRV-76** When a block stops being held, the outline is deleted, the subscriptions
  of DRV-71 are removed and the panel gets `placing` off.

## What a button uses

- **DRV-77** Flow per scenario (OUT-68): the cards are worked out first, with the room they
  need. Then every element is added hidden (opacity 0), in batches, and one update shows them
  all at once, labelling the arrows with their text in the same update. Nothing is shown
  piece by piece.
- **DRV-20** A selection on the board wins over text in the paste box (for Flow,
  Scenarios and Flow + Scenarios when the selection holds something usable: a
  `@builder` note, a scenario note, a flow frame or a scenario frame).
- **DRV-21** Flow + Scenarios:
  - paste box text (nothing usable selected) → the flow diagram and the scenario frame
    of the chosen mode, in view;
  - `@builder` notes → for each note, its flow diagram under the note, then its
    scenario frame; a note that cannot be read is named in the status (DRV-27);
  - a flow frame → a new scenario frame from the flow stored on it.
- **DRV-22** Scenarios: like DRV-21 without the flow diagram (the scenario frame goes
  under the note); a flow frame or a **scenario frame** → a new scenario frame of the
  chosen mode from the flow stored on the frame.
- **DRV-23** Flow: paste box text or `@builder` notes → the flow diagram only; scenario
  notes → for each, the flow of that scenario next to its frame, and its table
  under it (Scenario flow draws the flow without the table, DRV-60).
- **DRV-24** Test steps: the test step tables of the first of these that applies:
  1. a selected scenario frame → all its scenarios, in the mode it was drawn in;
  2. selected scenario notes → those scenarios (from the flow stored on their frame);
  3. selected `@builder` notes → all scenarios of the chosen mode (or the note's
     `@mode`);
  4. a selected flow frame → all scenarios of the chosen mode;
  5. the paste box text → all scenarios of the chosen mode (or its `@mode`).
- **DRV-25** Copy to clipboard: the same choice as Test steps (or a selected table, which may be
  a decision table frame, OUT-64) as tab-separated text, sent with `clip`.
- **DRV-57** Decision table: draws the decision table (CALC-90 to 94, OUT-60 to 64) of
  the scenarios chosen as for Test steps (DRV-24), below the selection or in view; with
  scenario notes selected, only those scenarios, one table for each frame they are in (nothing
  is drawn when one of them no longer knows its flow or its path); with several `@builder`
  notes selected,
  one table for each. Nothing is drawn, and the status says why, when there are more
  than 60 scenarios ("Could not draw: ... pick Pair or Each, press Decision table
  (interactive), or Copy beside Decision table"). On success the status is "Decision table drawn (N scenarios)" and the view
  flies to the table. When a flow it was drawn for has no step with two or more choices
  (CALC-94), the status goes on with ". Warning: no step has two or more choices, so
  there is nothing to decide"; the status is not marked bad (DRV-29).
- **DRV-79** (removed) The ID lookup (`ids`, `idflow`, `idtable`) is taken out with the By ID box (UI-49).
- **DRV-80** (removed) Fit page (`fit`) is taken out (UI-49). An interactive table is resized with the handles on the board.
- **DRV-78** Decision table (interactive) (`decisionhtml`): draws the page of OUT-70 for
  the same scenarios, from the same selection and mode as Decision table (DRV-57), below
  the selection or in view, one page for each `@builder` note selected. It is one iframe
  component, not boxes, so it has no 60-scenario limit. The page holds All, Pair and Each
  of the same flow (the counts of each mode, OUT-70), and opens on the chosen mode; a mode
  with more than 1000 scenarios is not in the page. Nothing else is drawn; the view flies to
  the page. The status is "Interactive decision table drawn (N scenarios)", and
  for a flow with nothing to decide it goes on with the warning of DRV-57, as the boxes do.
- **DRV-58** Copy decision table: sends `clip` with the text of the decision table (OUT-64)
  of the scenarios chosen as for the Decision table button (DRV-57), and draws nothing.
  There is no limit on the number of scenarios (the 60 of DRV-57 is a limit of drawing):
  every scenario is one more column in one long row, so a spreadsheet can freeze the first
  two columns. With several `@builder` notes selected the tables follow each other,
  separated by an empty line. For a flow with no step with two or more choices
  (CALC-94) the table is copied, and `clip` carries the warning of DRV-57 as `warning`.
  A selected table is not a source (UI-31): Copy to clipboard copies it.
- **DRV-59** A column head of a decision table (OUT-66) is a scenario note for every
  button: Flow draws that scenario's flow and its table, Test steps and Copy to clipboard
  give its test steps, Decision table draws a table of just the selected heads, and the
  panel counts it as a scenario (`scenarios`). The flow and mode come from the frame the
  head is in, never from the note the table was made from, and the scenario is found by its
  path, not by its ID, which counts within one mode (CALC-57). If any selected head's frame does
  not keep its flow (a table drawn by an older version), nothing is made of the selection: Test steps,
  Copy and Decision table say the scenarios no longer know their flow (Test steps and
  Copy add that the table is to be drawn again), and Flow draws nothing and says so (DRV-27).
  The same holds for a head that was changed, or moved to another table (DRV-62).
- **DRV-60** Scenario flow: the panel sends `flowonly` from the Scenario flow button
  (UI-34). For each selected scenario note it draws the flow of that scenario
  next to its frame, as Flow does (DRV-23), and nothing under it: no Test steps table. The
  status is "Done". A scenario that cannot be read is said as with Flow (DRV-27).
- **DRV-81** Copy to clipboard works out a flow's paths (CALC-96) in a worker the extension
  starts itself, from a script built from the pure core, so a long walk never stalls the
  driver. Without a worker, or when it breaks, the same work runs in the driver with the same
  answer; a worker silent for 60 seconds is ended and the press is answered with that.
  `cancelCopy` ends the worker and the press is answered with "Copy cancelled"; work done in
  the driver cannot be cancelled.
  Frames and notes already on the board are copied as drawn, in the driver.
- **DRV-61** Steps list: draws every step and every choice of the whole flow as one table
  (OUT-67), below the selection or in view, from the first of these that applies, as for
  the Decision table button (DRV-57): a selected scenario frame, selected scenario notes
  (or decision table column heads, DRV-59), selected `@builder` notes, a selected flow
  frame, the paste box text. The result does not depend on the mode and has no limit on
  size. Several scenarios or notes of one flow give one table; notes of different flows
  give a table each, in one frame. On success the status is "Steps list drawn (N steps)".
  A selected table is not a source (UI-31); Copy to clipboard copies a selected steps
  list as it copies any table (DRV-25) and says "Copied N steps".
- **DRV-63** Copy of the steps list (`copysteps`): sends `clip` with the text of the
  steps list (OUT-67) of the same source as Steps list (DRV-61), `what` "steps", and
  draws nothing. After any copy that sends `clip` no `status` follows, so the panel's
  "Copied" line stays.
- **DRV-26** A mode written in the text (`@all`, `@pair`, `@min`, one-line form)
  wins over the panel's switch. `@ep` is not a mode any more (SYN-22).
- **DRV-27** Nothing usable selected and no text: the status says "Write a flow in the
  box first, or select a note on the board"; when a selection is not usable, the
  status says what to select and describes what is selected. When a selected note cannot be
  read, the status is "Could not read this note as a flow: <problem>" ("N of M notes" when
  several are selected; the others are drawn). Nothing is added to the board for either.
- **DRV-28** Only one action runs at a time; a second press while busy answers "Busy,
  please wait". The driver stays busy until the action ends, however long it takes. A command
  that fails while reading the selection or the board is an error, never an empty board.
- **DRV-29** The status line after an action is marked bad when it starts with "Could
  not", "Write a flow", "Select" or "Cannot"; errors are reported as "Error: …".

## Starter notes

- **DRV-30** `template` with a known id drops that starter note (05-board-output,
  OUT-40) and answers with a status line naming it; an unknown id does nothing.

## Live counts

- **DRV-40** `preview` answers `counts` for the text, worked out with the quick search
  budget (CALC-22). While a flow note's counts are shown (DRV-42), `preview` is
  ignored.
- **DRV-45** On `target`, the counts follow the selection: one `@builder` note (`from`
  "note"); several, their counts and steps added up, each message starting with "Note k: "
  (`from` "notes"); a scenario frame, flow frame or interactive decision table, the flow it
  keeps (`from` "frame"). DRV-42 and DRV-43 apply to all of these.
- **DRV-46** The driver subscribes to the board's selection changes and answers each as a
  `target` message, so the panel follows the selection without waiting for its next poll
  (UI-30). The poll stays: it catches typing in a selected note.
- **DRV-41** The live counts include a coverage safety net (each mode checked against
  CALC-36, ERROR lines when one falls short) for flows of at most 300 scenarios.
- **DRV-42** On `target`, when exactly one `@builder` note is selected: a newly
  selected note is counted at once (`counts` with `from: "note"`); when the same note's
  text changed since the last poll, the driver answers `counting` and counts it at the
  next poll if the text is still the same; an unchanged text sends nothing.
- **DRV-43** When that note is no longer selected, the driver sends `recount` once.
- **DRV-44** Every count goes through the remembered analysis (CALC-80), so a button
  pressed after the panel counted the same flow does not count again.

## Data kept on the board

The board keeps what is needed to work on drawn things later. Keys must stay readable
by later versions; a renamed key is written under the new name and still read under
the old one.

- **DRV-50** Flow frame: `meta.e2eFlow` = the flow. A scenario's own flow frame
  (Flow on a scenario note): `meta.e2eCase` = true (old name, kept).
- **DRV-51** Flow diagram parts: steps `meta.kind = "step"`, `stepId`; red end boxes
  `kind = "end"`, `condId`; the green end `kind = "end-ok"`.
- **DRV-52** Scenario frame: `meta.e2eScenarios` = true, `mode`, `count` (scenarios
  shown), `flow`.
- **DRV-53** Scenario note: `meta.kind = "scenario"`, `id`, `type` ("happy" / "neg"),
  `path` = [step index, choice id or null] per item, `pri`, `noteVersion` = 1.
- **DRV-54** Table: `meta.e2eScenarioTable` = true, `scenarios` (count), `tsv` (the
  copy text). Tables from earlier versions have `cases` instead of `scenarios`: read
  `scenarios ?? cases ?? 1`.
- **DRV-55** A note in the flow syntax without stored data, or whose data is not used
  (DRV-62), is a flow note for every button: Flow draws only its flow (DRV-23), with no
  Test steps table. A scenario note of an older version, not in the flow syntax, is read
  back from its text as a scenario.
- **DRV-62** A copied element keeps the stored data of its original, so for every button
  and for the panel the data of a selected scenario is used only while it is still true.
  A scenario note in the flow syntax: its frame keeps a flow, and the note's `@title` ID,
  steps, choices and fields are those of its stored path in that flow (blank lines,
  comments, indentation and the rest of the title do not count). Otherwise it is a note
  like any the user typed: no stored data. A column head: its text is its ID, its path
  exists in its frame's flow and its `flowKey` (OUT-66), when it has one, is that
  flow's. Otherwise it no longer knows its flow (DRV-59). A note of an older version,
  not in the flow syntax, keeps its data only while it starts with its scenario ID, it has no
  `flowKey` and its path exists in the flow. A note that carries `noteVersion` (DRV-53) is
  always in the flow syntax: without `@builder` it has no stored data. A button used on a
  whole frame works from the flow stored on the frame, so edits to the notes or boxes
  inside it do not change what it gives.

## Linked frames

- **DRV-82** A flow or scenario frame drawn from an `@builder` note keeps `meta.link` =
  `owner` (its own id, so a copy of the frame is not linked), `source` (the note) and
  `children` (id and text of every element in it). It is **Outdated** when the flow of the
  note, or for a scenario frame the note's `@mode`, differs from the frame's. Frames of
  older versions and drawings from the paste box have no link.
- **DRV-83** Regenerate: the first press changes nothing and answers `review` with the
  counts added, removed and unchanged. A press with its `token`, while the source and frame
  are still those reviewed, draws the new frame at the old position, then removes the old
  one. It is refused when the frame's elements or their texts changed, or when the note has a
  reading warning, a flow error or an analysis that is not complete. If drawing fails the
  new elements are removed and the old frame is kept.
- **DRV-84** For a flow of at most 300 paths `counts` carries `coverage`: for each mode,
  the paths picked out of those listed and what they cover.

## Code layout

- **DRV-56** The driver is split by job, so each file stays short and has one reason
  to change. `src/index.ts` only starts the driver (`activate`, `onEvent`, the toolbar
  button). Every other file is reached from it:
  - `host.ts`: the command channel to Drawdy (`run`), ids, the busy flag (DRV-28) and
    `note` (a status text box on the board). The only file that keeps state about the
    connection.
  - `webview.ts`: opening the panel, the theme (UI-50), messages to the panel.
  - `panelMessages.ts`: messages from the panel (`preview`, `pull`, `target`,
    `template`, `action`) and the live counts of the selected note (DRV-40 to DRV-44).
  - `actions.ts`: what each button does (Flow, Scenarios, Flow + Scenarios, Test
    steps, Decision table, Copy to clipboard, starter note).
  - `tableActions.ts`: the table and copy buttons, exported through `actions.ts`.
  - `regenerate.ts`: linked frames (DRV-82, DRV-83).
  - `drawing.ts`: drawing the flow, the scenario frame and the tables on the board.
  - `decisionBoard.ts` (drawing the decision table as text boxes), used by the Decision
    table button; `textBox.ts`: the filled text boxes every note and the decision table
    are made of. `scenarioBoard.ts`, `scenarioTable.ts` and `render.ts` draw the scenario
    frame, the test steps tables and the flow diagram.
  - `core/`: everything that is not Drawdy: reading the text, the scenarios and modes, the
    texts of a report, the test steps and the decision table (CORE-01 to CORE-12, spec
    07). Files outside `core/` may import it; `core/` imports nothing from them.
  - `selection.ts`: reading the selection and the board, finding free space.
  A change of behaviour goes in the file of its job; no file may import `index.ts`.
