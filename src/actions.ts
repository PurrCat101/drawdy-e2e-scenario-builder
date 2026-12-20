import { type Flow, type Mode } from "./core/flow";
import { hasMarker, parseFlowText } from "./core/syntax";
import { withLimits } from "./core/limits";
import { scenarioFlow, scenarioFromText, pathFails } from "./core/scenarioFlow";
import type { Template } from "./core/templates";
import { generateId, run } from "./host";
import { fitHeight, textBox } from "./textBox";
import { flyTo, moved, placeFor, put } from "./placement";
import { anchorFor, readSelection, type Box, type Picked } from "./selection";
import { drawFlow, drawScenarioTable, drawScenarios } from "./drawing";
export { copyAction, copyDecisionAction, copyStepsAction, decisionAction, decisionHtmlAction,
    stepsListAction, tableAction, flowCardsAction } from "./tableActions";

/** What the panel's buttons do: draw flows, scenarios and tables, copy a table, add a starter note. */

/** Draw a flow (and its scenarios) from a model. Returns a status line. */
async function drawFromFlow(
    kind: "board" | "flow" | "scenarios",
    flow: Flow,
    mode: Mode,
    anchor: Box
): Promise<string> {
    if (kind === "scenarios") {
        // the scenarios only, no flow diagram
        const r = await drawScenarios(flow, mode, anchor);
        return r.error || withLimits("Scenarios drawn", r.notes);
    }
    const box = await drawFlow(flow, anchor);
    if (!box) return "Could not draw the flow (see the note on the board)";
    if (kind === "flow") {
        await flyTo([box.id], 0.5);
        return `Flow drawn (${flow.steps.length} steps)`;
    }
    const r = await drawScenarios(flow, mode, box);
    return r.error || withLimits("Flow and scenarios drawn", r.notes);
}

/** Draw from text typed in the panel. Returns a status line for the panel. */
export async function drawFromText(
    kind: "board" | "flow" | "scenarios",
    text: string,
    uiMode: Mode
): Promise<string> {
    const sel = await readSelection();
    const r = parseFlowText(text);
    // a mode written in a compact text (@pair ...) wins over the panel's switch
    const mode: Mode = r.mode ?? uiMode;
    if (!r.flow.steps.length) return "Cannot read the flow; check the syntax";
    const done = await drawFromFlow(kind, r.flow, mode, await anchorFor(sel));
    return r.warnings.length ? `${done} (${r.warnings.length} warnings, see the panel)` : done;
}

/** Width of a starter note: wide enough that the comment lines do not wrap much. */
const TEMPLATE_W = 520;

/**
 * Drop a starter note (a ready-made `@builder` text) on the board, where the placing
 * switch says (placement.ts). The writer edits it on the board, where there is
 * room, then selects it and presses Flow + Scenarios.
 */
export async function addTemplateNote(t: Template): Promise<string> {
    const vp = await run("command:camera:get-viewport-rect", undefined);
    const r = vp.value?.rect ?? { x: 0, y: 0, width: 1400, height: 900 };
    // a filled text box, as tall as its text needs (OUT-40, OUT-50)
    const height = fitHeight(t.text, TEMPLATE_W, 14);
    const [x, y] = await placeFor(r.x + 60, r.y + 60, TEMPLATE_W, height);
    const id = generateId();
    const box = textBox({ id, x, y, width: TEMPLATE_W, height, text: t.text, fontSize: 14, tone: "yellow" });
    const failed = await put(async (dx, dy) => {
        const add = await run("command:scene:add-drawdy-elements", { elements: moved([box], dx, dy) });
        return add.error ?? "";
    });
    if (failed) return "Could not add the starter note: " + failed;
    await flyTo([id], 0.5);
    return `Starter note added. Edit it on the board, then select it and press Flow + Scenarios`;
}

/** A selection no draw button can use: what to select instead, said in the panel (DRV-27). */
const HINT_BOARD = "Select a note that starts with @builder (or a flow frame), then press again";

/** What to say when notes could not be read as flows; "Done" when all of them could. */
const readStatus = (problems: string[], of: number) =>
    !problems.length
        ? "Done"
        : `Could not read ${of === 1 ? "this note" : `${problems.length} of ${of} notes`} as a flow: ${problems[0]}`;

/** Button 1: flow diagram + scenarios from the selected notes, or scenarios again. */
export async function actionBoard(sel: Picked[], uiMode: Mode = "pair", withFlow = true): Promise<string> {
    // a flow frame or a scenario frame: new scenarios, in the chosen mode, from the
    // flow stored on it (DRV-21, DRV-22)
    const frame = sel.find((p) => p.meta?.e2eFlow || (p.meta?.e2eScenarios && p.meta?.flow));
    if (frame) {
        const flow = (frame.meta.e2eFlow ?? frame.meta.flow) as Flow;
        if (!flow?.steps?.length) return "Cannot read the flow stored on this frame";
        const r = await drawScenarios(flow, uiMode, frame, frame.meta.link?.owner === frame.id ? frame.meta.link.source : undefined);
        return r.error || withLimits("Done", r.notes);
    }
    // only notes that start with @builder are read; the others are left alone
    const notes = sel.filter((p) => p.text.trim() && !p.meta?.kind && hasMarker(p.text));
    if (!notes.length) return `${HINT_BOARD}. ${describeSel(sel)}`;
    const problems: string[] = [];
    const drawNotes = new Set<string>();
    for (const n of notes) {
        const r = parseFlowText(n.text);
        if (!r.flow.steps.length) {
            problems.push(r.warnings[0] ?? "no step found (start a step with a number)");
            continue;
        }
        // "scenarios" only: the scenarios go under the note itself, with no flow drawing
        const box = withFlow ? await drawFlow(r.flow, n, { source: n.id }) : n;
        if (box) {
            const d = await drawScenarios(r.flow, r.mode ?? uiMode, box, n.id);
            if (d.error) return d.error;
            d.notes.forEach((x) => drawNotes.add(x));
        }
    }
    return withLimits(readStatus(problems, notes.length), [...drawNotes]);
}

const HINT_FLOW = "Select a note that starts with @builder, or a scenario note (TSS-… / TSN-…), then press again";

/** What is selected, in a few words, for a hint (helps when nothing happens). */
function describeSel(sel: Picked[]): string {
    const p = sel[0];
    const text = p.text.replace(/\s+/g, " ").slice(0, 50);
    return `Selected: ${sel.length} item(s) (${p.type}${text ? ': "' + text + '"' : ""})`;
}

/**
 * Button 2: draw a flow, without scenarios.
 *  - a note with the flow text   -> that flow, under the note
 *  - a scenario note (TSS-/TSN-) -> the flow of just that scenario, next to its frame
 */
export async function actionFlow(sel: Picked[], withTable = true): Promise<string> {
    const items = sel.filter(
        (p) =>
            p.meta?.kind === "scenario" ||
            /^\s*TS[SN]-\d+/.test(p.text) ||
            (p.text.trim() && hasMarker(p.text))
    );
    if (!items.length) return `${HINT_FLOW}. ${describeSel(sel)}`;
    const problems: string[] = [];
    let last: string | null = null;
    for (const p of items) {
        // a scenario note keeps its data (DRV-62), or is a note of an older version
        // ("TSS-04821 ..."); a note in the flow syntax without data is a flow (DRV-55)
        const isScenario = p.meta?.kind === "scenario" || (!hasMarker(p.text) && /^\s*TS[SN]-\d+/.test(p.text));
        let sub: Flow | null = null;
        let name: string | undefined;
        let success = true;
        if (isScenario) {
            // exact: the path and flow stored on the note and its frame
            if (Array.isArray(p.meta?.path) && p.frameId) {
                const fr = p.parent;
                const flow = fr?.meta?.flow as Flow | undefined;
                if (flow?.steps?.length) {
                    const path = p.meta.path as [number, string | null][];
                    sub = scenarioFlow(flow, path);
                    success = !pathFails(flow, path);
                    name = `E2E Flow · ${p.meta.id ?? "scenario"}`;
                }
            }
            // or the older text ("1. Step → label")
            if (!sub) {
                const t = scenarioFromText(p.text);
                if (t) {
                    sub = t.flow;
                    success = !t.fails;
                    name = `E2E Flow · ${t.id}`;
                }
            }
        } else {
            // the flow syntax (a note that starts with @builder)
            const f = parseFlowText(p.text).flow;
            if (f.steps.length) {
                sub = f;
                // no green end when nothing gets past the last step (OUT-11)
                const lastConds = f.steps[f.steps.length - 1].conds;
                success = !lastConds.length || lastConds.some((c) => c.action !== "end");
            }
        }
        if (!sub) {
            problems.push(describeSel([p]));
            continue;
        }
        // a case goes next to its scenario frame (near the note, in view); a flow
        // goes under its note
        let at: [number, number] | undefined;
        if (isScenario) {
            const fr = p.parent;
            at = fr ? [fr.x + fr.width + 200, p.y] : [p.x + p.width + 200, p.y];
        }
        const box = await drawFlow(sub, p, { name, success, at, source: isScenario ? undefined : p.id });
        if (box) last = box.id;
        // a case note: the flow of that case, and under it the table of that case
        if (box && isScenario && withTable) await drawScenarioTable(sub, name ?? "E2E Flow", box);
    }
    if (last) {
        await flyTo([last], 0.5);
    }
    return readStatus(problems, items.length);
}
