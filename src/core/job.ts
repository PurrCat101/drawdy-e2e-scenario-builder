// DRV-62: the work of one Copy press as plain data, so it can run in a worker and come back
// as a message: the paths of the scenarios a mode picks, not objects that point into the flow.

import { analyze } from "./analysis";
import type { Flow, Mode } from "./flow";
import { limitNotes } from "./limits";
import type { Scenario } from "./scenarios";

/** A scenario without its pointers: each path item is [step index, choice id or null]. */
export type PickedItem = {
    n: number;
    id: string;
    type: "happy" | "neg";
    loops: number;
    pri: number;
    path: [number, string | null][];
};

export type PickResult = { items: PickedItem[]; notes: string[]; ms: number };

/** What a worker is asked to do. */
export type PickRequest = { flow: Flow; mode: Mode; budgetMs: number; limit: number };

/** The scenarios `mode` picks for `flow`, walking up to `limit` paths and searching up to `budgetMs`. */
export function pickJob({ flow, mode, budgetMs, limit }: PickRequest): PickResult {
    const t0 = Date.now();
    const a = analyze(flow, budgetMs, limit);
    const items = a.pick(mode).map((sc) => ({
        n: sc.n,
        id: sc.id,
        type: sc.type,
        loops: sc.loops,
        pri: sc.pri,
        path: sc.path.map((v) => [v.i, v.c ? v.c.id : null] as [number, string | null]),
    }));
    return { items, notes: limitNotes(a, mode), ms: Date.now() - t0 };
}

/** The scenarios back, with their choices taken from `flow` (the flow they were picked for). */
export function rehydrate(flow: Flow, items: readonly PickedItem[]): Scenario[] {
    const byId = new Map(flow.steps.flatMap((s) => s.conds).map((c) => [c.id, c]));
    return items.map((it) => ({
        n: it.n,
        id: it.id,
        type: it.type,
        loops: it.loops,
        pri: it.pri,
        path: it.path.map(([i, id]) => ({ i, c: id === null ? null : byId.get(id) ?? null })),
    }));
}
