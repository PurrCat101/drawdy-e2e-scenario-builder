// CALC-95 CALC-96 OUT-73: every limit is named with its number, and Copy walks further than the board.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFlowText } from "../src/core/syntax.ts";
import { analyze, clearCache, COPY_BUDGET_MS, COPY_LIMIT, FULL_BUDGET_MS, PATH_LIMIT } from "../src/core/analysis.ts";
import { heightNote, LIMITS, limitNotes, MAX_BOARD_ELEMENTS, tooManyElements, withLimits } from "../src/core/limits.ts";
import { renderScenarioTables } from "../src/scenarioTable.ts";
import { scenarioFlow } from "../src/core/scenarioFlow.ts";
import { scenarioPath } from "../src/drawing.ts";

/** steps x choices paths: 5x5 = 3,125, 7x3 = 2,187 */
const grid = (steps: number, choices: number) =>
    "@builder\n" + Array.from({ length: steps }, (_, i) => `${i + 1}. s${i}\n` + Array.from({ length: choices }, (_, j) => `   - c${i}_${j}`).join("\n")).join("\n");

test("CALC-95: the limits are one list, each with a name that holds its number and the rule it is checked by", () => {
    assert.deepEqual(LIMITS.map((l) => l.id), ["paths", "walk", "time", "pairs", "decision", "height", "elements"]);
    for (const l of LIMITS) {
        assert.match(l.name, /\d/, l.id + " has its number in its name");
        assert.match(l.rule, /^(CALC|DRV|OUT)-\d+$/);
    }
    assert.equal(PATH_LIMIT, 1000);
    assert.equal(COPY_LIMIT, 20_000);
    assert.equal(COPY_BUDGET_MS, 10_000);
    assert.equal(FULL_BUDGET_MS, 3000);
});

test("CALC-95: paths: a flow past the limit says which limit, its number, and what was added; a flow under it says nothing", () => {
    clearCache();
    const small = analyze(parseFlowText(grid(3, 3)).flow);
    assert.deepEqual(limitNotes(small), []);
    const big = analyze(parseFlowText(grid(7, 3)).flow);
    const all = limitNotes(big, "all");
    assert.equal(all.length, 1);
    assert.match(all[0], /^Reached the limit of 1,000 paths: All lists the first 1,000 and \d[\d,]* more found to cover every choice$/);
    assert.match(limitNotes(big, "pair")[0], /^Reached the limit of 1,000 paths: Pair picks from the first 1,000 and /);
    assert.match(limitNotes(big, "min")[0], /Each picks from the first 1,000/);
    // the flow check names the number of the run as well (it said "1,000" whatever the limit was)
    const msg = big.issues().find((i) => /paths: All lists/.test(i.msg))!.msg;
    assert.match(msg, /^More than 1,000 paths: All lists the first 1,000, plus /);
});

test("CALC-95: the walked paths and the search time are named with their numbers", () => {
    const gen = { capped: true, walkBounded: true, extra: 0, searchComplete: false, pairsComplete: false } as any;
    const notes = limitNotes({ gen, limit: 1000, budgetMs: 3000 });
    assert.equal(notes.length, 2);
    assert.match(notes[0], /^Reached the limit of 200,000 walked paths/);
    assert.match(notes[1], /^Reached the search time limit of 3 s: some pairs of choices may be missing$/);
    assert.match(limitNotes({ gen: { ...gen, walkBounded: false, searchComplete: true }, limit: 20_000, budgetMs: 10_000 })[0], /limit of 20,000 paths/);
    assert.match(limitNotes({ gen: { ...gen, walkBounded: false, pairsComplete: false }, limit: 20_000, budgetMs: 10_000 })[1], /time limit of 10 s/);
});

test("CALC-95: withLimits puts the notes after the status, none changes nothing", () => {
    assert.equal(withLimits("Done", []), "Done");
    assert.equal(withLimits("Done", ["a", "b"]), "Done · a · b");
});

test("CALC-96: Copy's analysis walks 20,000 paths: a flow of 3,125 paths is whole, and Pair picks fewer than from the board's 1,000", () => {
    clearCache();
    const flow = parseFlowText(grid(5, 5)).flow;
    const board = analyze(flow, FULL_BUDGET_MS, PATH_LIMIT);
    const copy = analyze(flow, COPY_BUDGET_MS, COPY_LIMIT);
    assert.equal(board.gen.capped, true);
    assert.equal(copy.gen.capped, false);
    assert.equal(copy.gen.list.length, 3125);
    assert.deepEqual(limitNotes(copy), []);
    assert.ok(copy.pick("pair").length < board.pick("pair").length, `${copy.pick("pair").length} < ${board.pick("pair").length}`);
    // every pair of choices is still in the smaller set: 5 steps x 5 choices needs at least 25 scenarios
    assert.ok(copy.pick("pair").length >= 25);
    // another limit is another answer, each remembered on its own
    assert.notEqual(copy, board);
    assert.equal(analyze(flow, COPY_BUDGET_MS, COPY_LIMIT), copy);
    assert.equal(analyze(flow, FULL_BUDGET_MS, PATH_LIMIT), board);
});

test("OUT-73: a table past 200,000 units high is cut and says so; a small one is not", () => {
    const flow = parseFlowText(grid(2, 2)).flow;
    const g = analyze(flow).pick("all");
    const items = (n: number) =>
        Array.from({ length: n }, (_, k) => ({ title: "TSS-" + k, flow: scenarioFlow(flow, scenarioPath(g[k % g.length])) }));
    const gen = () => "id" + Math.random();
    // a Test steps table shows one scenario at a time, so only a steps list grows with its content
    const small = renderScenarioTables({ scenarios: items(3), name: "t", origin: [0, 0], generateId: gen, stepsList: true });
    assert.equal(small.cut, false);
    const huge = renderScenarioTables({ scenarios: items(30000), name: "t", origin: [0, 0], generateId: gen, stepsList: true });
    assert.equal(huge.cut, true);
    assert.match(heightNote(), /^Reached the limit of 200,000 units of table height: .*Copy to clipboard/);
});

test("OUT-74: a drawing of more elements than the limit is refused with the number, before anything is placed", () => {
    assert.equal(MAX_BOARD_ELEMENTS, 1500);
    assert.equal(tooManyElements(1500), "");
    assert.equal(tooManyElements(10), "");
    assert.match(tooManyElements(1590), /^Could not draw: 1,590 elements is more than the limit of 1,500 for one drawing; pick Pair or Each, cut the flow, or press Copy to clipboard$/);
});
