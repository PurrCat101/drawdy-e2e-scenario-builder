# Limits

[← Back to the README](../README.md)


No limit is silent: when a button's result was cut by one, its status says
`Reached the limit of N ...` with the number. The limits are:

| Limit | What it cuts |
| --- | --- |
| 1,000 paths (board and panel), 20,000 (Copy) | All lists the first paths; the other modes choose from them, plus a path found for each choice and pair the list missed |
| 200,000 walked paths | the walk of a flow with very many orders of the same rounds |
| search time: 3 s (a button), 0.3 s (while typing), 10 s (Copy) | the search past the paths limit: some pairs of choices may be missing |
| 2,000 pairs of choices (Copy in Pair) | Copy is refused before it starts, with the number and why; Each is never refused |
| 60 scenarios in one decision table | drawing only; Copy decision table has no such limit |
| 200,000 units of table height | the table drawn is cut; Copy to clipboard has all of it |
| 1,500 elements in one drawing | the drawing is refused before anything is placed; pick Pair or Each, or Copy |

**Copy walks further than the board.** Copy to clipboard and Copy decision table are for a
spreadsheet, so for a flow they work out themselves (the paste box, a flow note, a drawn
flow) they walk up to 20,000 paths. With a bigger pool Pair finds a smaller set: a flow of
5 steps with 5 choices each gives 78 scenarios on the board and 30 when copied. Copy in **All** is refused for a flow of more than 1,000 paths (choose Pair or Each). A scenario
frame or scenario note selected on the board is copied as drawn, so the copy always matches
the board. The walk runs in a worker the extension starts itself, so a big flow does
not stall the page; if the browser gives no worker it runs in the driver as before.

