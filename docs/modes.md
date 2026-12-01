# How scenarios are counted and picked

[← Back to the README](../README.md)

How All lists every path, what Pair and Each pick from them and what each one promises,
and how scenarios are numbered.

## How the scenarios are counted

**All** walks every path the flow allows, from step 1 to where it ends. Here is a
small flow to count by hand:

```text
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

```mermaid
flowchart LR
    S1["1. Sign in"] -->|"ok · 8 paths"| S2["2. Pick an item"]
    S1 -->|"failed · 1 path"| E1(["end"])
    S2 -->|"shirt · 4"| S3["3. Pay"]
    S2 -->|"shoes · 4"| S3
    S2 -.->|"sold out ↻ · 4"| S2
    S3 -->|"paid · 4"| H(["flow complete"])
    S3 -->|"declined · 4"| E2(["end"])
```

The number on an arrow is how many of the scenarios use that choice. There are **9**
scenarios: 4 Happy (they reach the end of step 3) and 5 Negative (they stop on an
`-> end`).

To check a count yourself, work backwards from the last step. Let *P(step)* be the
number of ways to finish from that step; a choice adds 1 if it ends the flow, or
*P(next step)* if it continues:

- Step 3: paid → 1 (flow complete) + declined → 1 (end) = **2**
- Step 2, after the loop has been used (the `sold out` choice is no longer offered):
  shirt → 2 + shoes → 2 = **4**
- Step 2, loop still available: shirt → 2 + shoes → 2 + sold out → 4 = **8**
- Step 1: ok → 8 + failed → 1 = **9**

What each part of the syntax does to the count:

| In the flow | Effect |
| --- | --- |
| A step with several choices | one branch per choice; the branches multiply with the steps after them |
| A step with no choices | passes through; no effect |
| `-> end` | that branch stops there and is one Negative scenario, however many steps remain |
| `-> loop to step N` | goes back and takes that step again. Each use counts against `max` (default 1); once used up, the choice is simply no longer offered, it does not end the scenario |
| `sets` / `needs` | a choice with `needs` is offered only if the path already carries the tag; a tag stays for the rest of the path. Choices that cannot be offered are cut, together with every scenario through them |
| `distinct` | on a loop back to a step: the choices already taken at that step are not offered again, and rounds that differ only in order count once |

`sets` / `needs` is what keeps impossible paths out. In this flow, only 2 of the 4
combinations can happen:

```text
1. Account
- level 1 [sets lv1]
- level 2 [sets lv2]
2. Buy a premium item
- allowed [needs lv2]
- blocked -> end [needs lv1]
```

Level 1 can only be blocked, level 2 can only be allowed, so there are **2** scenarios
(1 Happy, 1 Negative) instead of 4.

The other modes pick from these scenarios (see Modes below). They never invent a
scenario: Pair and Each give a subset of what All lists.

## Modes

Choose the mode with the panel's buttons; each one's tooltip says what it picks.

| Mode | What you get |
| --- | --- |
| All | every path that can actually be walked. Past 1,000 paths it lists the first 1,000 and adds one path for each choice and pair they missed, so the other modes can still cover them; the panel shows the All count as `N+` and the plan line says it is partial, and the flow check says so |
| Pairwise (2-wise), the default | every choice, and every pair of choices that can meet on a path, is in at least one scenario, and so is the plain way through (a Happy path with the fewest loops) |
| Each (each-choice, 1-wise) | a small set of scenarios that touch every choice and include the plain way through, Happy paths first. Not always the smallest possible |

The header of the scenario frame always shows the counts of all three modes, so
you can compare them.

### What each mode guarantees

"Coverage" means something different in each mode, and only All covers every path.
The header of a scenario frame prints the coverage it measured against All
(choices, loop ends and pairs, as `x/y`), then either `OK: every choice … is
covered` or `MISSING …` with the names of what is left out, so you do not have to
take it on trust. The panel shows an `ERROR` if any mode ever misses what it promises
(it should not happen; it is a safety net).

| Mode | How it picks | Always covers | Does not promise |
| --- | --- | --- | --- |
| All | every path, up to 1,000 (past that: the first 1,000, plus a path found for each choice, loop end and pair the first 1,000 missed) | every path while under 1,000 | every path past 1,000 |
| Pairwise | greedy: take the scenario that covers the most choices, loop ends, pairs and the base path not yet covered (ties: higher priority, then shorter), until nothing is left; then drop any scenario the others already cover | every choice, every loop at its full `max`, every pair of choices that can share a path, and the base path | three choices together, order, every number of rounds in between |
| Each | greedy, taking Happy paths first, then paths with at most one failing choice, then any, until every choice, loop end and the base path is covered; then drop any scenario the others already cover | every choice, every loop at its full `max`, and the base path | any two choices together, every number of rounds in between |

So every mode reaches 100% of what it promises, but only All reaches 100% of the
paths. A "loop end" is a loop with `max 2` or more taken its full `max` times: every
mode has at least one scenario that does it, because the last round allowed is a
boundary worth testing. The rounds in between (for `max 3`: 1 and 2 rounds) are only
in All.

The **base path** is a Happy scenario that goes round loops the fewest times, usually
not at all: the plain way through the flow. Pair and Each always include one. Without
it a mode could pick only paths that loop, because a choice that leaves a loop
(`- no more`) is also taken after going round it: in a checkout flow with an "add
another product" loop, Pair once picked four scenarios that all added a second product,
and none that bought one product and paid.

#### The math

**Counting paths (All).** Work backwards from the last step, as in "How the scenarios
are counted". With no `end`, `loop` or `needs`, the number of paths is the product of
the number of choices at each step (a step with none counts as 1).

**Loops.** A loop choice with `max m` can be taken at most m times on a path, so a
step is passed at most m + 1 times. Going round a step with k choices, whose
steps in between can be passed in q ways, gives (k·q)^r paths for r passes, added
up for r from 1 to m + 1.

**`distinct`.** The same loop with `distinct` allows each choice at the first step
only once and counts a set of rounds once whatever the order, so r passes give
C(k, r)·q^r paths (C is "k choose r", the number of ways to pick r different choices):

> scenarios = Σ over r = 1 … min(k, m + 1) of C(k, r) · q^r

For k = 3 choices, m = 2 and nothing in between (q = 1): 3 + 3 + 1 = 7, against
3 + 9 + 27 = 39 without `distinct`.

**Each and Pairwise (greedy set cover).** Each scenario "covers" some items: its
choices (Each), or its choices and every pair of its choices (Pairwise). Greedy keeps
picking the scenario that covers the most items not covered yet, and stops when
all items are covered. It always stops with full coverage, because every item is on
some scenario. The base path counts as one more item in both modes. Finding the
smallest set is a hard problem (NP-hard), so greedy can pick more than the minimum. For
Pairwise, which is plain greedy, the result is at most about 1 + ln d times the minimum,
where d is the most items one scenario covers. Each prefers readable scenarios first,
so it has no such bound.

After greedy, both modes **prune**: from the last scenario picked to the first, a
scenario is dropped when the others still cover everything it covers. A scenario picked
early can become useless later (Each starts with a Happy path that does not loop, then
may add a Happy path that loops and takes the same choices too). Pruning removes such
scenarios; it does not search for a smaller set, so Each can still, in some flows, pick
more scenarios than Pair. Both always reach 100% of what they promise.

To check a size by hand (a flow without loops):

- Each needs at least ⌈choices ÷ the most choices on one path⌉ scenarios.
- Pairwise needs at least as many scenarios as there are pairs of choices that can
  meet between the two steps with the most such pairs (a path takes one choice per
  step, so it covers one pair of those two steps).

These formulas are checked by the tests (`test/oracle.test.ts`).

### Flow check

The panel and the scenario frame list problems found in the flow: a step no scenario
can reach, a choice no scenario uses, a `needs` that refers to a tag nobody sets, a
loop that points forward, duplicate or empty labels.

## Scenario IDs

Scenarios are numbered in the order the board lists them (Happy first, then by
priority): the Happy ones are `TSS-001`, `TSS-002`, `TSS-003`..., the Negative ones
`TSN-001`, `TSN-002`... With 3 Happy and 2 Negative scenarios you get `TSS-001` to
`TSS-003` and `TSN-001`, `TSN-002`.

Each mode numbers what it picks. The scenarios of Pair or Each count again from
`001`, so the biggest ID of a mode is its count: Each-Choice with 5 scenarios, 3 Happy
and 2 Negative, ends at `TSS-003` and `TSN-002`, however many All has. The scenario
notes, the tables, the copied text and the decision table of one mode all use these IDs,
so an ID traces back from any of them. The same scenario can have another ID in another
mode, so name the mode when you quote an ID.

The same flow always gives the same IDs. When you change the flow and a scenario is
added or removed, the IDs after it move: a new scenario in the middle of the Happy list
turns the old `TSS-003` into `TSS-004`. So when a ticket or a test management tool
refers to an ID, regenerate and check the scenario it points to before you trust the
number.

Boards drawn by earlier versions show `TSS-04821`-style IDs (0.2.0); they
still work, as does any `TSS-`/`TSN-` number.
