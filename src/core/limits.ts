// CALC-95: every limit the tool has, by name, and the words it says when one is reached.
// A limit is never silent: whatever it cuts, the person is told its name and its number.

import type { Analysis } from "./analysis";
import type { Mode } from "./flow";
import { fmt } from "./scenarios";

export type Limit = {
    id: string;
    /** the limit in words, with its number */
    name: string;
    /** where it is checked (a rule, for the spec and the tests) */
    rule: string;
};

/** Every limit, so none is added without a name and a test (see test/limits.test.ts). */
export const LIMITS: readonly Limit[] = [
    { id: "paths", name: "paths listed (1,000 on the board, 20,000 for Copy)", rule: "CALC-95" },
    { id: "walk", name: "200,000 walked paths", rule: "CALC-24" },
    { id: "time", name: "search time past the paths limit (3 s on a button, 0.3 s while typing, 10 s for Copy)", rule: "CALC-22" },
    { id: "decision", name: "60 scenarios in one decision table", rule: "DRV-58" },
    { id: "height", name: "200,000 units of table height", rule: "OUT-73" },
    { id: "elements", name: "1,500 elements drawn at once", rule: "OUT-74" },
] as const;

/**
 * What an analysis cut, in words: one line per limit it reached, naming the limit and
 * its number. Empty when nothing was cut. The same lines go to the status of a button
 * and to the flow check.
 */
export function limitNotes(a: Pick<Analysis, "gen" | "limit" | "budgetMs">, mode: Mode = "all"): string[] {
    const g = a.gen;
    const out: string[] = [];
    if (!g.capped) return out;
    if (g.walkBounded) out.push(`Reached the limit of ${fmt(200_000)} walked paths: only the paths found first are listed`);
    else {
        const more = g.extra ? ` and ${fmt(g.extra)} more found to cover every choice` : "";
        out.push(
            mode === "all"
                ? `Reached the limit of ${fmt(a.limit)} paths: All lists the first ${fmt(a.limit)}${more}`
                : `Reached the limit of ${fmt(a.limit)} paths: ${mode === "pair" ? "Pair" : "Each"} picks from the first ${fmt(a.limit)}${more}`
        );
    }
    if (g.searchComplete === false || g.pairsComplete === false)
        out.push(`Reached the search time limit of ${a.budgetMs / 1000} s: some pairs of choices may be missing`);
    return out;
}

/** "Test steps drawn (12 scenarios) · Reached the limit of ..." */
export const withLimits = (status: string, notes: string[]) => (notes.length ? `${status} · ${notes.join(" · ")}` : status);

/** OUT-73: the table drawn is cut where the board cannot go on (200,000 units high) */
export const heightNote = () => "Reached the limit of 200,000 units of table height: the rest of the table is cut, use Copy to clipboard for all of it";

/** OUT-74: most elements one press draws on the board. A guess that fits what Drawdy has been seen to take: to be set from a real board. */
export const MAX_BOARD_ELEMENTS = 1500;

/** OUT-74: why a drawing was not placed, or "" when its number of elements is allowed. Said before anything is placed. */
export function tooManyElements(n: number): string {
    return n > MAX_BOARD_ELEMENTS
        ? `Could not draw: ${fmt(n)} elements is more than the limit of ${fmt(MAX_BOARD_ELEMENTS)} for one drawing; pick Pair or Each, cut the flow, or press Copy to clipboard`
        : "";
}
