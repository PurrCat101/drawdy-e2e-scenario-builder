import { modeOr, type Flow, type Mode } from "./core/flow";
import { hasMarker, parseFlowText } from "./core/syntax";
import { renderScenarioTables } from "./scenarioTable";
import { drawFlowCards, type FlowSource } from "./flowCards";
import { scenarioRows, flowStepRows, flowStepsToTsv, scenariosToTsv, type ScenarioItem } from "./core/testSteps";
import { analyze, COPY_BUDGET_MS, COPY_LIMIT, FULL_BUDGET_MS, PATH_LIMIT } from "./core/analysis";
import { heightNote, limitNotes, tooBigToCopy, tooManyElements, withLimits } from "./core/limits";
import { rehydrate } from "./core/job";
import { runPick } from "./pickWorker";
import { MODE_LABEL, orderScenarios } from "./core/scenarioText";
import { buildDecisionTable, decisionToTsv, MAX_DECISION_SCENARIOS } from "./core/decisionTable";
import { renderDecisionTables } from "./decisionBoard";
import { decisionPageElement, decisionPageSize, MAX_PAGE_SCENARIOS, type PageModeTable } from "./decisionHtml";
import type { Scenario } from "./core/scenarios";
import { scenarioFlow } from "./core/scenarioFlow";
import { generateId } from "./host";
import { toPanel } from "./webview";
import { flyTo, moved, placeFor, put } from "./placement";
import {
    anchorFor,
    readSelection,
    tableCount,
    type Box,
    type Picked,
} from "./selection";
import {
    addInBatches,
    scenarioPath,
    scenarioTitle,
} from "./drawing";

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
        // CALC-97, CALC-98: a copy that is too big is refused before any work is done
        const why = tooBigToCopy(flow, mode, () => analyze(flow, FULL_BUDGET_MS, PATH_LIMIT).gen.capped);
        if (why) throw new Error("Copy: " + why);
        await toPanel({ type: "progress", text: "Finding paths for copy..." });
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
            const fr = p.parent;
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
        if (unknown)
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
export async function copyAction(text: string, uiMode: Mode, gherkin = false): Promise<string> {
    // a table selected on the board (it carries its own text)
    const sel = await readSelection();
    const table = sel.find((p) => typeof p.meta?.tsv === "string");
    if (table && !gherkin) {
        await toPanel({ type: "clip", text: table.meta.tsv, scenarios: tableCount(table.meta), what: table.meta.unit });
        return "";
    }
    const got = await collectScenarios(text, uiMode, true);
    if (typeof got === "string") return got;
    await toPanel({ type: "clip", text: gherkin ? asGherkin(got.scenarios) : scenariosToTsv(got.scenarios), scenarios: got.scenarios.length, notes: got.notes });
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
        const groups = new Map<string, Picked[]>();
        for (const p of scenarioNotes) {
            if (!p.parent?.meta.flow?.steps?.length)
                return "Could not draw: a selected scenario no longer knows its flow";
            if (!groups.has(p.frameId)) groups.set(p.frameId, []);
            groups.get(p.frameId)!.push(p);
        }
        const sources: DecisionSource[] = [];
        for (const group of groups.values()) {
            const first = group[0];
            const { flow, mode: storedMode } = first.parent!.meta;
            const mode = modeOr(storedMode, uiMode);
            const paths = new Set(group.map(p => JSON.stringify(p.meta.path)));
            const notes = new Set<string>();
            const scenarios = (await picksOf(flow, notes, mode, false))
                .filter(s => paths.has(JSON.stringify(scenarioPath(s))));
            if (scenarios.length !== paths.size) return "Could not draw: some paths no longer match the frame";
            sources.push({ flow, scenarios, mode, anchor: first, notes: [...notes] });
        }
        return sources;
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

export function asGherkin(items: ScenarioItem[]) {
    const line = (s: string) => s.replace(/\s+/g, " ").trim();
    return ["Feature: E2E scenarios", ...items.map(item => {
        const lines = ["  Scenario: " + line(item.title)];
        for (const r of scenarioRows(item.flow)) {
            if (r.pre) lines.push("    Given " + line(r.pre));
            if (r.data) lines.push("    Given test data " + line(r.data));
            lines.push("    When " + line(r.step) + (r.cond ? " - " + line(r.cond) : ""));
            if (r.exp) lines.push("    Then " + line(r.exp));
        }
        return lines.join("\n");
    })].join("\n\n");
}
