![E2E Scenario Builder logo](icon.png)

# E2E Scenario Builder — Drawdy extension

Write an end-to-end flow as plain text on a Drawdy board. The extension draws the flow
diagram, works out its test scenarios (happy, negative and loop), and gives you the test
steps of each one as tables you can paste into a spreadsheet.

![From an empty board: open the panel, drop the template, draw the flow and its scenarios, pick a mode, filter the interactive decision table by a choice, and check one scenario's flow and test steps](docs/images/quick-start.gif)

## Quick start

1. **Open the panel.** Install the extension and click its button on the right edge of
   the board.
2. **Get a flow.** Press **Template**, then click the board to put the sample note down.
   It is an online-shop checkout that uses every piece of the syntax, explained in `#`
   lines.
3. **Select the note** and press **Flow + Scenarios**. Click the board to put the
   result down (or Esc to cancel).
4. **Look at a scenario.** Select one of the green or pink notes and press **Scenario
   flow + steps**: its own flow, and a table of what to do and what to expect at each step.
5. **Make it yours.** Edit the note on the board, or start a new note whose first line is
   `@builder`. The numbers on the mode buttons follow as you type.

When nothing is selected, the panel says how to start; a greyed out button says in its
tooltip what to select to use it.

![The panel beside a flow note, its flow diagram, its scenario notes, and the flow and test steps of TSS-001](assets/demo.jpg)

## Updating a flow (0.10.0)

Draw from an @builder note on the board. After editing the note, select its original
Flow or Scenarios frame. When the source changed the panel says
**Outdated**, shows the counts that would change and a **Replace frame** button. An up to
date frame shows nothing. Repeat for each frame you want to update.
Changed scenarios count as a removal and an addition. The new frame starts at the same
position with fresh IDs, layout and styling. Allow space for a larger frame.
The extension checks the generated text and frame membership before replacement.
If these changed, draw a fresh frame instead. Frames from older versions, copied
frames and drawings from the paste box have no source link.

Open **Coverage & validation** to check the current mode or **Copy Gherkin**.
Coverage compares the selected paths with listed paths. For previews above 300
paths use the scenario frame. Check limit warnings before interpreting percentages.
Copy is refused, with the reason, for All past 1,000 paths and for Pair past 2,000 pairs of choices: use Each.
**Write flow** has one custom template slot. Saving replaces the previous template.
It uses webview local storage if available and otherwise lasts for this session.

## What you can do

| You want to | Do this | More |
| --- | --- | --- |
| See every way through the flow | Select the note, **Flow + Scenarios**. Green notes complete the flow, pink ones end early, orange ones go round a loop | [The panel](docs/panel.md) |
| Test with fewer scenarios | Pick a mode at the top: **All** (every path), **Pair** (every pair of choices, the default) or **Each** (every choice once). Each button shows its count | [Modes](docs/modes.md#modes) |
| Hand test steps to a tester | **Test steps**, or **Copy** beside it and paste into a spreadsheet: one row per step, with setup, test data and expected result | [The panel](docs/panel.md#what-the-buttons-use) |
| See which scenario takes which choice | **Decision table (interactive)**: click a step or a choice to keep only the scenarios that take it. **Decision table** draws it as boxes you can edit | [Decision table](docs/decision-table.md) |
| Check one scenario | Select its note (`TSS-…` or `TSN-…`), **Scenario flow + steps** | [Scenario IDs](docs/modes.md#scenario-ids) |
| Review the flow itself, not scenarios | **Steps list**: every step and choice once, with its requirement ids | [The panel](docs/panel.md) |
| Compare scenarios on the diagram | **Flow per scenario**: one small flow card for each scenario | [The panel](docs/panel.md) |
| Write in the panel instead | **Write flow**, or **Syntax** for a short reminder | [Syntax](docs/syntax.md) |

## A flow in a few lines

```
@builder
@title Online shop: checkout
1. Authentication
   - Log in [P1]
     sets: user
     data: username user_001, password Passw0rd!
     expect: 200 OK, the header shows "user_001", a session token is issued
   - Continue as guest [P2]
     sets: guest
2. Select Products
   - Shirt
   - Shoes
3. Add to Shopping Cart
   - Added [P1]
   - Out of stock -> end [negative]
     expect: 409 OUT_OF_STOCK, the cart item count does not change
```

A number starts a **step**, a `-` starts a **choice** of that step, and the lines under
them hold the `setup:`, `data:` and `expect:` of each test step. `-> end` makes a choice
end the flow (a negative scenario), and `-> loop to step 2` goes back. These lines are
taken from the starter template; [the syntax](docs/syntax.md) has the whole of it.

## Words used

| Word | Means |
| --- | --- |
| **Flow** | The whole business flow you write: steps, each with its choices |
| **Scenario** | One path through the flow, from the first step to where it ends. **Happy** when it completes the flow (loops included), **Negative** when it ends early. IDs are `TSS-001` (happy) and `TSN-001` (negative) |
| **Test step** | One step of a scenario with the choice taken there, and its setup, test data and expected result. One row of a Test steps table |

## Documentation

- [The panel, button by button](docs/panel.md): every button, what it uses for what is
  selected, placing results, what is drawn.
- [Writing a flow: the text syntax](docs/syntax.md): steps, choices, fields, loops,
  priorities, tags, the one-line form, reading problems.
- [Writing a flow that tests well](docs/writing-good-flows.md): test data, outcomes, loops.
- [How scenarios are counted and picked](docs/modes.md): All, Pair and Each, what each one
  guarantees, the math, the flow check, scenario IDs.
- [A prompt for an AI that writes the flow](docs/prompt-for-ai.md): copy it into an AI chat with your requirement.
- [Limits](docs/limits.md): every limit, what it cuts, and why Copy walks further than the board.
- [Decision table](docs/decision-table.md): the interactive page and the table of boxes,
  and tracing a column back to its scenario.
- [Contributing](CONTRIBUTING.md): the specs, the tests and the check by hand before a
  release.
- [Changelog](CHANGELOG.md).

## Credits

The scenario generation (paths, pairwise, each-choice and flow checks) is the author's own
work, written for this extension.

## License

[MIT](LICENSE) © 2026 PurrCat101. You can use, change and share this extension freely; keep the copyright line and the license text with every copy, which is how the author gets credit.
