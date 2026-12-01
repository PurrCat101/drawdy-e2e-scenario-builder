import { modeOr, type Flow, type Mode } from "./core/flow";
import { hasMarker, parseFlowText } from "./core/syntax";
import { renderScenarioTables } from "./scenarioTable";
import { drawFlowCards, type FlowSource } from "./flowCards";
import { flowStepRows, flowStepsToTsv, scenariosToTsv, type ScenarioItem } from "./core/testSteps";
import { analyze, COPY_BUDGET_MS, COPY_LIMIT, FULL_BUDGET_MS, PATH_LIMIT } from "./core/analysis";
import { heightNote, limitNotes, tooManyElements, withLimits } from "./core/limits";
import { rehydrate } from "./core/job";
import { runPick } from "./pickWorker";
import { MODE_LABEL, orderScenarios } from "./core/scenarioText";
import { buildDecisionTable, decisionToTsv, MAX_DECISION_SCENARIOS } from "./core/decisionTable";
import { renderDecisionTables } from "./decisionBoard";
import { decisionPageElement, decisionPageSize, MAX_PAGE_SCENARIOS, type PageModeTable } from "./decisionHtml";
import type { Scenario } from "./core/scenarios";
import { scenarioFlow, scenarioFromText, pathFails } from "./core/scenarioFlow";
import type { Template } from "./core/templates";
import { generateId, run } from "./host";
import { fitHeight, textBox } from "./textBox";
import { toPanel } from "./webview";
import { flyTo, moved, placeFor, put } from "./placement";
import {
    anchorFor,
    readElements,
    readSelection,
    tableCount,
    type Box,
    type Picked,
} from "./selection";
import {
    addInBatches,
    drawFlow,
    drawScenarioTable,
    drawScenarios,
    scenarioPath,
    scenarioTitle,
} from "./drawing";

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

/**
 * Button 3: the test sequence of many scenarios as tables (step, condition, setup,
 * test data, expected result), to check them against the flow. From the text in
 * the panel, from a selected scenario frame (all its scenarios) or from selected
 * scenario notes.
 */
type Collected = { scenarios: ScenarioItem[]; anchor: Box; label: string; source?: FlowSource; notes: string[] };

/**
 * The scenarios `mode` picks for a flow, for a button. Copy walks further than the board does
 * (CALC-96), in a worker (DRV-81), but only for a flow it works out itself: a frame or a
 * note already on the board is copied as drawn, with the board's limits, here.
 */
const picksOf = async (flow: Flow, notes: Set<string>, mode: Mode, big: boolean): Promise<Scenario[]> => {
    if (big) {
        const r = await runPick({ flow, mode, budgetMs: COPY_BUDGET_MS, limit: COPY_LIMIT });
        r.notes.forEach((n) => notes.add(n));
        return rehydrate(flow, r.items);
    }
    const a = analyze(flow, FULL_BUDGET_MS, PATH_LIMIT);
    limitNotes(a, mode).forEach((n) => notes.add(n));
    return a.pick(mode);
};

/** The scenarios to show as tables: the selection on the board wins over the panel's text. */
async function collectScenarios(text: string, uiMode: Mode, forCopy = false): Promise<Collected | string> {
    const sel = await readSelection();
    const scenarios: ScenarioItem[] = [];
    let anchor: Box | null = null;
    let label = "Test steps";
    // the flow and each scenario's path through it, when the scenarios come from one flow
    const paths: [number, string | null][][] = [];
    let calls = 0;
    let origin: Flow | null = null;
    const notes = new Set<string>();
    const fromList = async (flow: Flow, mode: Mode, big = forCopy) => {
        calls++;
        origin = calls === 1 ? flow : null;
        for (const sc of orderScenarios(await picksOf(flow, notes, mode, big))) {
            const sub = scenarioFlow(flow, scenarioPath(sc));
            scenarios.push({ title: scenarioTitle(sc.id, sc.type, sc.pri, sub), flow: sub });
            paths.push(scenarioPath(sc));
        }
    };
    const frame = sel.find((p) => p.meta?.e2eScenarios && p.meta?.flow);
    const scenarioNotes = sel.filter((x) => x.meta?.kind === "scenario" && Array.isArray(x.meta.path));
    const flowNotes = sel.filter((x) => !x.meta?.kind && x.text.trim() && hasMarker(x.text));
    const flowFrame = sel.find((x) => x.meta?.e2eFlow);
    const page = pageOf(sel);
    if (frame) {
        const mode = modeOr(frame.meta.mode, uiMode);
        await fromList(frame.meta.flow as Flow, mode, false);
        anchor = frame;
        label = `Test steps · ${mode.toUpperCase()}`;
    } else if (page) {
        // an interactive decision table: its flow, in the mode the panel has (OUT-72)
        await fromList(page.meta.flow as Flow, uiMode, false);
        anchor = page;
        label = `Test steps · ${uiMode.toUpperCase()}`;
    } else if (scenarioNotes.length) {
        let unknown = 0;
        for (const p of scenarioNotes) {
            const fr = p.frameId ? (await readElements([p.frameId]))[0] : undefined;
            const flow = fr?.meta?.flow as Flow | undefined;
            if (!flow?.steps?.length) {
                unknown++;
                continue;
            }
            const sub = scenarioFlow(flow, p.meta.path as [number, string | null][]);
            const pri = p.meta.pri ?? p.text.match(/·\s*P(\d)/)?.[1];
            scenarios.push({ title: scenarioTitle(String(p.meta.id), String(p.meta.type), pri, sub), flow: sub });
            anchor = anchor ?? p;
        }
        // DRV-59: a head of a table drawn by an older version has no flow to go back to
        if (unknown && !scenarios.length)
            return "Could not read: the selected scenarios no longer know their flow (a table drawn by an older version, or a column head changed or moved); draw it again";
    } else if (flowNotes.length) {
        for (const p of flowNotes) {
            const r = parseFlowText(p.text);
            if (!r.flow.steps.length) continue;
            await fromList(r.flow, r.mode ?? uiMode);
            anchor = anchor ?? p;
        }
        label = `Test steps · ${uiMode.toUpperCase()}`;
    } else if (flowFrame) {
        await fromList(flowFrame.meta.e2eFlow as Flow, uiMode);
        anchor = flowFrame;
        label = `Test steps · ${uiMode.toUpperCase()}`;
    } else if (text) {
        const r = parseFlowText(text);
        if (!r.flow.steps.length) return "Cannot read the flow; check the syntax";
        const mode = r.mode ?? uiMode;
        await fromList(r.flow, mode);
        anchor = await anchorFor(sel);
        label = `Test steps · ${mode.toUpperCase()}`;
    }
    if (!scenarios.length || !anchor)
        return "Write a flow in the box first, or select a scenario frame / scenario note on the board";
    return { scenarios, anchor, label, source: origin && paths.length === scenarios.length ? { flow: origin, paths } : undefined, notes: [...notes] };
}

/**
 * Button 3: the test sequence of many scenarios as tables (step, condition, setup,
 * test data, expected result), to check them against the flow.
 */
export async function tableAction(text: string, uiMode: Mode): Promise<string> {
    const got = await collectScenarios(text, uiMode);
    if (typeof got === "string") return got;
    const { scenarios, anchor, label, notes } = got;
    const size = renderScenarioTables({ scenarios, name: label, origin: [0, 0], generateId });
    const many = tooManyElements(size.elements.length);
    if (many) return many;
    const origin = await placeFor(anchor.x, anchor.y + anchor.height + 120, size.width, size.height);
    const out = renderScenarioTables({ scenarios, name: `${label} · ${scenarios.length} scenarios`, origin, generateId });
    const failed = await put((dx, dy) => addInBatches(moved(out.elements, dx, dy)));
    if (failed) return "Could not draw the table: " + failed;
    await flyTo([out.frameId], 0.3);
    return withLimits(`Table drawn (${scenarios.length} scenarios)`, out.cut ? [...got.notes, heightNote()] : got.notes);
}

/** Flow per scenario: one card per scenario of the chosen mode (flowCards.ts). */
export async function flowCardsAction(text: string, uiMode: Mode): Promise<string> {
    const got = await collectScenarios(text, uiMode);
    if (typeof got === "string") return got;
    const failed = await drawFlowCards(got.scenarios, got.anchor, got.source);
    if (failed) return "Could not draw the flow cards: " + failed;
    return withLimits(`Flow per scenario drawn (${got.scenarios.length} scenarios)`, got.notes);
}

/**
 * Button 4: the same scenarios as tab-separated text, sent to the panel, which puts it
 * on the clipboard (a click in the panel is a real user action; the board's embedded
 * pages cannot reliably write to the clipboard).
 */
export async function copyAction(text: string, uiMode: Mode): Promise<string> {
    // a table selected on the board (it carries its own text)
    const sel = await readSelection();
    const table = sel.find((p) => typeof p.meta?.tsv === "string");
    if (table) {
        await toPanel({ type: "clip", text: table.meta.tsv, scenarios: tableCount(table.meta), what: table.meta.unit });
        return "";
    }
    const got = await collectScenarios(text, uiMode, true);
    if (typeof got === "string") return got;
    await toPanel({ type: "clip", text: scenariosToTsv(got.scenarios), scenarios: got.scenarios.length, notes: got.notes });
    return "";
}

/** Said when a decision table is made for a flow with nothing to decide (CALC-94). */
const NOTHING_TO_DECIDE = "Warning: no step has two or more choices, so there is nothing to decide";

/**
 * Copy decision table: the text of the decision table (CALC-90 to 94) of the scenarios
 * chosen as for the Decision table button, without drawing it and without the limit of
 * MAX_DECISION_SCENARIOS (DRV-58). One long row of scenarios, for a spreadsheet.
 */
export async function copyDecisionAction(text: string, uiMode: Mode): Promise<string> {
    const got = await collectDecision(text, uiMode, true);
    if (typeof got === "string") return got;
    const parts: string[] = [];
    let n = 0;
    let warn = false;
    for (const src of got) {
        const dt = buildDecisionTable(src.flow, src.scenarios);
        warn ||= !dt.decides;
        parts.push(decisionToTsv(dt));
        n += dt.columns.length;
    }
    await toPanel({ type: "clip", text: parts.join("\n\n"), scenarios: n, notes: [...new Set(got.flatMap((s) => s.notes))], ...(warn ? { warning: NOTHING_TO_DECIDE } : {}) });
    return "";
}

/** The selected interactive decision table, if any: it keeps its flow (OUT-72). */
function pageOf(sel: Picked[]): Picked | undefined {
    return sel.find((p) => p.meta?.e2eDecisionPage && Array.isArray(p.meta.flow?.steps));
}

/** A flow and the scenarios to make a decision table of, with where to draw it. */
type DecisionSource = { flow: Flow; scenarios: Scenario[]; mode: Mode; anchor: Box; notes: string[] };

/** The same choice as Table (DRV-24), but with the scenarios themselves and their flow. */
async function collectDecision(text: string, uiMode: Mode, forCopy = false): Promise<DecisionSource[] | string> {
    const sel = await readSelection();
    const frame = sel.find((p) => p.meta?.e2eScenarios && p.meta?.flow);
    const scenarioNotes = sel.filter((x) => x.meta?.kind === "scenario" && Array.isArray(x.meta.path));
    const flowNotes = sel.filter((x) => !x.meta?.kind && x.text.trim() && hasMarker(x.text));
    const flowFrame = sel.find((x) => x.meta?.e2eFlow);
    const of = async (flow: Flow, mode: Mode, anchor: Box, big = forCopy): Promise<DecisionSource> => {
        const notes = new Set<string>();
        return { flow, mode, scenarios: await picksOf(flow, notes, mode, big), anchor, notes: [...notes] };
    };
    // an interactive decision table: its flow, in the mode the panel has (OUT-72)
    const page = pageOf(sel);
    if (page) return [await of(page.meta.flow as Flow, uiMode, page, false)];
    if (frame) return [await of(frame.meta.flow as Flow, modeOr(frame.meta.mode, uiMode), frame, false)];
    if (scenarioNotes.length) {
        // the notes of the first frame: their flow is stored on it
        const first = scenarioNotes[0];
        const fr = first.frameId ? (await readElements([first.frameId]))[0] : undefined;
        const flow = fr?.meta?.flow as Flow | undefined;
        if (!flow?.steps?.length) return "Could not draw: the selected scenario notes no longer know their flow";
        // the notes' paths, not their IDs, say which scenarios they are: an ID counts within
        // one mode (CALC-57), so it is not unique across modes (OUT-66)
        const mode = modeOr(fr?.meta?.mode, uiMode);
        const key = (path: unknown) => JSON.stringify(path);
        const paths = new Set(scenarioNotes.filter((p) => p.frameId === first.frameId).map((p) => key(p.meta.path)));
        const notes = new Set<string>();
        const scenarios = (await picksOf(flow, notes, mode, false)).filter((s) => paths.has(key(scenarioPath(s))));
        if (!scenarios.length) return "Could not draw: the selected scenarios are not in the flow any more";
        return [{ flow, scenarios, mode, anchor: first, notes: [...notes] }];
    }
    if (flowNotes.length) {
        const out: DecisionSource[] = [];
        for (const p of flowNotes) {
            const r = parseFlowText(p.text);
            if (r.flow.steps.length) out.push(await of(r.flow, r.mode ?? uiMode, p));
        }
        return out.length ? out : "Cannot read the flow; check the syntax";
    }
    if (flowFrame) return [await of(flowFrame.meta.e2eFlow as Flow, uiMode, flowFrame)];
    if (text) {
        const r = parseFlowText(text);
        if (!r.flow.steps.length) return "Cannot read the flow; check the syntax";
        return [await of(r.flow, r.mode ?? uiMode, await anchorFor(sel))];
    }
    return "Write a flow in the box first, or select a scenario frame / scenario note on the board";
}

/**
 * Button 4b: the decision table of the same scenarios (CALC-90 to 94), drawn as text
 * boxes below the selection or in view (OUT-60 to 64).
 */
export async function decisionAction(text: string, uiMode: Mode): Promise<string> {
    const got = await collectDecision(text, uiMode);
    if (typeof got === "string") return got;
    let drawn = 0;
    let first = "";
    let warn = false;
    for (const src of got) {
        const dt = buildDecisionTable(src.flow, src.scenarios);
        warn ||= !dt.decides;
        if (dt.columns.length > MAX_DECISION_SCENARIOS)
            return `Could not draw: ${dt.columns.length} scenarios is too many for one decision table (at most ${MAX_DECISION_SCENARIOS}); pick Pair or Each, press Decision table (interactive), or Copy beside Decision table`;
        const name = `Decision table · ${MODE_LABEL[src.mode]}`;
        const size = renderDecisionTables({ table: dt, flow: src.flow, mode: src.mode, name, origin: [0, 0], generateId });
        const many = tooManyElements(size.elements.length);
        if (many) return many;
        const origin = await placeFor(src.anchor.x, src.anchor.y + src.anchor.height + 120, size.width, size.height);
        const out = renderDecisionTables({ table: dt, flow: src.flow, mode: src.mode, name, origin, generateId });
        const failed = await put((dx, dy) => addInBatches(moved(out.elements, dx, dy)));
        if (failed) return "Could not draw the decision table: " + failed;
        drawn += dt.columns.length;
        first = first || out.frameIds[0];
    }
    await flyTo([first], 0.3);
    return withLimits(`Decision table drawn (${drawn} scenarios)` + (warn ? `. ${NOTHING_TO_DECIDE}` : ""), [...new Set(got.flatMap((s) => s.notes))]);
}

/**
 * Button: the decision table as an interactive page (OUT-70), drawn beside the boxes of
 * Decision table (DRV-78). The same scenarios and the same text; no limit on their number,
 * since the page scrolls.
 */
export async function decisionHtmlAction(text: string, uiMode: Mode): Promise<string> {
    const got = await collectDecision(text, uiMode);
    if (typeof got === "string") return got;
    let drawn = 0;
    let first = "";
    let warn = false;
    for (const src of got) {
        // the page holds All, Pair and Each of the same flow, switched on the page (OUT-70)
        const a = analyze(src.flow);
        const modes: PageModeTable[] = (["all", "pair", "min"] as const).map((m) => {
            const scenarios = a.pick(m);
            const table = scenarios.length > MAX_PAGE_SCENARIOS ? null : buildDecisionTable(src.flow, scenarios);
            return { mode: m, count: scenarios.length, table };
        });
        const dt = buildDecisionTable(src.flow, src.scenarios);
        warn ||= !dt.decides;
        const name = `Decision table (interactive) · ${MODE_LABEL[src.mode]}`;
        const size = decisionPageSize(modes, src.mode);
        const origin = await placeFor(src.anchor.x, src.anchor.y + src.anchor.height + 120, size.width, size.height);
        // the choices that loop back to an earlier step (shown ↻ on the page)
        const loops = new Set(src.flow.steps.flatMap((s) => s.conds.filter((c) => c.action === "loop").map((c) => c.id)));
        const el = decisionPageElement({ modes, active: src.mode, name, origin, generateId, loops, flow: src.flow });
        const failed = await put((dx, dy) => addInBatches(moved([el], dx, dy)));
        if (failed) return "Could not draw the interactive decision table: " + failed;
        drawn += dt.columns.length;
        first = first || el.drawdyElementId;
    }
    await flyTo([first], 0.3);
    return withLimits(`Interactive decision table drawn (${drawn} scenarios)` + (warn ? `. ${NOTHING_TO_DECIDE}` : ""), [...new Set(got.flatMap((s) => s.notes))]);
}

/**
 * Steps list: every step and every choice of the whole flow as one table, with a Req
 * column (DRV-61, OUT-67), drawn below the selection. Not scenarios: nothing here depends
 * on the mode, and there is no limit on size.
 */
export async function stepsListAction(text: string, uiMode: Mode): Promise<string> {
    const got = await collectSteps(text, uiMode);
    if (typeof got === "string") return got;
    const { scenarios, steps, anchor } = got;
    const name = `Steps list · ${steps} ${steps === 1 ? "step" : "steps"}`;
    const size = renderScenarioTables({ scenarios, name, origin: [0, 0], generateId, stepsList: true });
    const many = tooManyElements(size.elements.length);
    if (many) return many;
    const origin = await placeFor(anchor.x, anchor.y + anchor.height + 120, size.width, size.height);
    const out = renderScenarioTables({ scenarios, name, origin, generateId, stepsList: true });
    const failed = await put((dx, dy) => addInBatches(moved(out.elements, dx, dy)));
    if (failed) return "Could not draw the steps list: " + failed;
    await flyTo([out.frameId], 0.3);
    return withLimits(`Steps list drawn (${steps} steps)`, out.cut ? [heightNote()] : []);
}

/** Copy of the steps list: the text of that table, without drawing it (DRV-63). */
export async function copyStepsAction(text: string, uiMode: Mode): Promise<string> {
    const got = await collectSteps(text, uiMode);
    if (typeof got === "string") return got;
    const tsv = got.scenarios.map((s) => flowStepsToTsv(s.flow)).join("\n\n");
    await toPanel({ type: "clip", text: tsv, scenarios: got.steps, what: "steps" });
    return "";
}

/** The whole flows a steps list is made of: one table each, however much of a flow is selected. */
async function collectSteps(text: string, uiMode: Mode) {
    const got = await collectDecision(text, uiMode);
    if (typeof got === "string") return got;
    const flows: DecisionSource[] = [];
    for (const src of got) if (!flows.some((f) => JSON.stringify(f.flow) === JSON.stringify(src.flow))) flows.push(src);
    const scenarios = flows.map((f, k) => ({ title: flows.length > 1 ? `Flow ${k + 1}` : "All steps", flow: f.flow }));
    const steps = scenarios.reduce((a, cs) => a + flowStepRows(cs.flow).length, 0);
    return { scenarios, steps, anchor: flows[0].anchor };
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
        const r = await drawScenarios(flow, uiMode, frame);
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
        const box = withFlow ? await drawFlow(r.flow, n) : n;
        if (box) {
            const d = await drawScenarios(r.flow, r.mode ?? uiMode, box);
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
                const fr = (await readElements([p.frameId]))[0];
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
            const fr = p.frameId ? (await readElements([p.frameId]))[0] : undefined;
            at = fr ? [fr.x + fr.width + 200, p.y] : [p.x + p.width + 200, p.y];
        }
        const box = await drawFlow(sub, p, { name, success, at });
        if (box) last = box.id;
        // a case note: the flow of that case, and under it the table of that case
        if (box && isScenario && withTable) await drawScenarioTable(sub, name ?? "E2E Flow", box);
    }
    if (last) {
        await flyTo([last], 0.5);
    }
    return readStatus(problems, items.length);
}
