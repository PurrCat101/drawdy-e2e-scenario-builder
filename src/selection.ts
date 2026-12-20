import { hasMarker } from "./core/syntax";
import type { Flow } from "./core/flow";
import { flowKey, noteMatches, pathFits } from "./core/stored";
import { run } from "./host";

/** Reading the board: what is selected, what is where, and where there is free room. */

export type Box = { x: number; y: number; width: number; height: number };

export type Picked = {
    id: string;
    type: string;
    text: string;
    meta: Record<string, any>;
    frameId: string;
    parent?: Picked;
    x: number;
    y: number;
    width: number;
    height: number;
};

/** Read elements by id: text, meta, frame and geometry. */
export async function readElements(ids: string[]): Promise<Picked[]> {
    if (!ids.length) return [];
    const got = await run("command:scene:get-drawdy-elements", {
        drawdyElementIds: ids,
        properties: ["type", "text", "meta", "frameId", "x", "y", "width", "height"],
    });
    if (got.error) throw new Error(got.error);
    const els: Partial<Picked>[] = got.value?.drawdyElements ?? [];
    return els.map((e) => ({
        id: e.id ?? "",
        type: e.type ?? "",
        text: typeof e.text === "string" ? e.text : "",
        meta: e.meta ?? {},
        frameId: e.frameId ?? "",
        x: e.x ?? 0,
        y: e.y ?? 0,
        width: e.width ?? 0,
        height: e.height ?? 0,
    }));
}
export async function currentSelectionIds(): Promise<string[]> {
    const cur = await run("command:scene:get-current-selected-drawdy-elements", undefined);
    if (cur.error) throw new Error(cur.error);
    return cur.value?.drawdyElementIds ?? [];
}

/**
 * The selected elements, with the stored data of a scenario kept only while it is still
 * true (DRV-62): a copy keeps the data of its original, and its text can be edited.
 */
export async function readSelection(): Promise<Picked[]> {
    const sel = await readElements(await currentSelectionIds());
    const scenarios = sel.filter((p) => p.meta.kind === "scenario");
    if (!scenarios.length) return sel;
    const frames = await readElements([...new Set(scenarios.map((p) => p.frameId).filter(Boolean))]);
    const frameOf = new Map(frames.map((f) => [f.id, f]));
    return sel.map(p => {
        if (p.meta.kind !== "scenario") return p;
        const parent = frameOf.get(p.frameId);
        const valid = checked(p, parent?.meta);
        return valid.frameId && valid.meta.kind ? { ...valid, parent } : valid;
    });
}

function checked(p: Picked, frame: Record<string, any> | undefined): Picked {
    const flow = frame?.flow as Flow | undefined;
    // a scenario note, written in the flow syntax: when its data is no longer what it
    // says, it is a note like any the user typed
    if (hasMarker(p.text)) return noteMatches(p.text, flow, p.meta.id, p.meta.path) ? p : { ...p, meta: {} };
    if (p.meta.noteVersion) return { ...p, meta: {} };
    // notes of older versions are not in the flow syntax: nothing to compare with
    if (!/^\s*TS[SN]-\d+\s*$/.test(p.text)) {
        const legacy = /^\s*TS[SN]-\d+\b/.test(p.text) && !p.meta.flowKey && pathFits(flow, p.meta.path);
        return legacy ? p : { ...p, meta: {} };
    }
    // a column head of a decision table: without its flow it says so (DRV-59)
    const same =
        p.text.trim() === p.meta.id && pathFits(flow, p.meta.path) && (!p.meta.flowKey || p.meta.flowKey === flowKey(flow!));
    return same ? p : { ...p, frameId: "" };
}

/** Where a drawing from typed text goes: under the selected element, else in view. */
export async function anchorFor(sel: Picked[]): Promise<Box> {
    if (sel.length) return sel[0];
    const vp = await run("command:camera:get-viewport-rect", undefined);
    const r = vp.value?.rect ?? { x: 0, y: 0, width: 1400, height: 900 };
    return { x: r.x + 60, y: r.y + 60, width: 0, height: 0 };
}

/* ----------------------------- free-space search ---------------------------- */

/** Boxes of everything already on the board (elements that have a size). */
export async function occupiedRects(): Promise<Box[]> {
    const got = await run("command:scene:get-drawdy-elements", {
        properties: ["x", "y", "width", "height"],
    });
    if (got.error) throw new Error(got.error);
    const els: Box[] = got.value?.drawdyElements ?? [];
    return els
        .filter(
            (e) =>
                typeof e.x === "number" &&
                typeof e.y === "number" &&
                e.width > 0 &&
                e.height > 0
        )
        .map((e) => ({ x: e.x, y: e.y, width: e.width, height: e.height }));
}

/**
 * Find a free spot for a w x h block, starting at (x, y). While the block would
 * overlap something (with `gap` of breathing room) it moves down to just below
 * that thing, so new results stack under what is already there.
 */
export function findFree(
    occupied: Box[],
    x: number,
    y: number,
    w: number,
    h: number,
    gap = 100
): [number, number] {
    let cy = y;
    const column = occupied.filter(o => o.x < x + w + gap && o.x + o.width > x - gap);
    column.sort((a, b) => a.y - b.y);
    for (const o of column) {
        if (o.y >= cy + h + gap) break;
        cy = Math.max(cy, o.y + o.height + gap);
    }
    return [x, cy];
}

/** Size of the frame (first element) a render would produce. */
export const frameSize = (els: any[]): { w: number; h: number } => ({
    w: els[0].width,
    h: els[0].height,
});

/**
 * How many scenarios a table holds (a steps list: how many steps); tables drawn by earlier
 * versions stored it as `scenarios` or `cases`.
 */
export const tableCount = (meta: Record<string, any>): number => Number(meta.count ?? meta.scenarios ?? meta.cases ?? 1);
