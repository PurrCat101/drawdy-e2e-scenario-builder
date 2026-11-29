# Contributing

What the extension must do is written in [`specs/`](specs/README.md), one file per
area (panel, driver, calculation, syntax, board output, testing). The specs are the
source of truth: a change in behaviour changes the spec in the same commit, and tests
name the rules they check (`CALC-17`).

```
npm run dev        # dev server for "Add extension dev server" in Drawdy
npm test           # tests: text syntax, scenarios, tables, the buttons (see below)
npm run gen:editor # rebuild the pages embedded in src/ (runs before dev and build)
```

## Tests

`npm test` needs no browser and no extra packages. GitHub Actions runs the same checks
(plus the typecheck, the build, and that `src/panelHtml.ts` matches the panel page) on
every push and pull request:

- `test/syntax.test.ts`: the text syntax, the scenario counts, notes and tables.
- `test/driver.test.ts`: the driver against a small fake Drawdy host (an in-memory
  scene), and the panel page against a stub DOM. It checks what each button does for
  each kind of selection (scenario note, scenario frame, flow frame, table, `@builder`
  note, nothing), the copy text, where a table is placed, and which buttons are on.
- `test/specs.test.ts`: the specs themselves: rule IDs are unique and every rule a
  test names exists. `npm run spec:coverage` lists the rules no test names yet.
- `test/oracle.test.ts`: the scenario generator against a second, independent
  enumerator on random flows, plus checks that Pair and Each keep every choice and
  pair, and `distinct` against its closed form.
- `test/property.test.ts`: rules that hold for every flow, with flows made by
  fast-check: writing a flow and reading it back, scenario IDs, the modes, loops and
  the decision table. A failing flow is shrunk and kept as a plain example.
- `test/decision.test.ts`: the decision table on fixed flows: its rows, the marks, how it is drawn (text boxes, bars, one frame per ten
  scenarios) and the text it copies.

These tests do not see how things *look*, or what Drawdy itself does. Before a
release, check by hand in Drawdy (about five minutes):

1. Add the dev server, allow the permissions, click the extension's button: the
   panel opens in English.
2. Press **Write flow** and type a flow with `setup:` / `data:` / `expect:`: the line at
   the top reads "Text box flow · N steps" and the mode buttons show their counts; after
   a typo, **← Back** shows a warning that reads `Line N: ...` when opened.
3. **Flow + Scenarios** with **Place: By hand**: an outline follows the pointer and the
   view does not move. Pan the board (nothing is placed), then click an empty spot: a
   flow frame and a scenario frame appear there, happy scenarios first. Press it again
   and press Esc: nothing is drawn. Press it once more and choose **Auto**: it is placed at
   once. Stay on **Auto** for the steps below.
4. Select one scenario note: the line says "1 scenario note selected",
   **Scenario flow + steps** and **Scenario flow** replace **Flow + Scenarios**, and
   **Flow** and **Scenarios** are greyed out. Press
   **Test steps** and **Scenario flow + steps**: one table, and the scenario's flow with its test
   steps. The buttons sit under the headings **Draw** and **Tables**, and with a note selected and
   nothing unfolded the panel needs no scrolling. Unselect everything: a "Start here" line and
   **Write flow**, **Template** and **Syntax** come first.
5. Select the scenario frame and press **Copy** (beside Test steps), then paste into a
   spreadsheet: one row per test step, a **Scenario** column first.
6. Select a table and press **Copy** (beside Test steps): it copies that table.
7. Select the scenario frame and press **Decision table**: a frame of boxes appears under
   it, a green **Success** bar over the happy scenarios and a red **Negative** bar over
   the others, and an X where a scenario takes a choice. The boxes can be moved and edited. Select
   the frame and press **Copy** (beside Test steps): pasted into a spreadsheet it has the scenario
   IDs as heads and a **Group** row.
8. Copy a scenario note, change a step name in the copy and select it: the line says
   "1 flow note", and **Flow** draws only the flow.
9. Press **Template**: a yellow note that starts with `@builder` appears in
   view and the camera flies to it (with **Place: Auto**); a second press puts the next note below the first,
   not on top. Select a note and press **Flow + Scenarios**: a
   flow and scenarios are drawn. Open **Write flow** and press **← Back**.
10. **Speed with a big flow.** Paste this into a new note (it has more than 1,000
   paths), select the note and type in it:
   `@builder` then ten steps `1. S0` … `10. S9`, each with `- a`, `- b`, `- c`, `- d`.
   While typing, the mode buttons fade and come back about a second after you
   stop, with "counted in … s" in the messages if it took long. Drawdy must stay responsive while you
   type and while it counts (if the whole page freezes for a moment, the extension
   runs on Drawdy's main thread: report it). Then press **Flow + Scenarios**: it
   should not wait again for the count.

The code has two halves. `src/core/` knows nothing about Drawdy: it reads the text syntax
(`syntax.ts`, the only place that does, so the panel and the board actions always agree),
works out the scenarios and modes, and makes the texts, test steps and decision table.
Everything else in `src/` is the Drawdy extension: it draws what the core gives and talks
to the board. A web page can use the core as it is: `npm run build:core` writes
`dist-core/e2e-core.js` (one ES module; `buildReport(text, mode)` is the call to start
with, see `specs/07-core.md`). `gen:editor` only embeds `editor/panel.html` into
`src/panelHtml.ts`.
