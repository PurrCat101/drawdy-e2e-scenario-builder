// The live preview of a flow text: scenario counts and flow problems, kept light.
// Pure logic, so the extension's panel and any other front end can use it.

import { parseFlowText } from "./syntax";
import { analyze, PREVIEW_BUDGET_MS } from "./analysis";
import type { Flow } from "./flow";
import { coverageLines } from "./scenarioText";

/** Above this many scenarios, the live preview skips the coverage safety net. */
const SAFETY_NET_MAX = 300;

/**
 * Scenario counts and flow problems for a text, for the live preview. Kept light:
 * the search past 1,000 paths gets a short budget, and the coverage safety net runs
 * only for flows of a moderate size (the scenario frame always reports coverage).
 */
export function previewOf(text: string) {
    const t0 = Date.now();
    const r = parseFlowText(text);
    return previewOfFlow(r.flow, r.warnings.slice(0, 4), t0);
}

/** The same for a flow already read, such as the one a drawn frame keeps. */
export function previewOfFlow(flow: Flow, reading: string[] = [], t0 = Date.now()) {
    if (!flow.steps.length) return { counts: null, steps: 0, issues: reading, ms: Date.now() - t0 };
    const a = analyze(flow, PREVIEW_BUDGET_MS);
    const gen = a.gen;
    const counts = a.counts();
    // a safety net: each mode must keep its promise; say so loudly if one does not
    const broken =
        gen.list.length > SAFETY_NET_MAX
            ? []
            : (["pair", "min"] as const).flatMap((m) =>
                  coverageLines(a.pick(m), gen, m)
                      .filter((l) => l.startsWith("MISSING"))
                      .map((l) => `ERROR: ${m.toUpperCase()} ${l}`)
              );
    // said first, so the panel never folds it away
    const limit = !gen.capped
        ? []
        : [
              gen.searchComplete === false || gen.pairsComplete === false
                  ? "Too big to list every path: some choices or pairs may be missing (see the flow check)."
                  : "Too big to list every path. Pair and Each still cover the flow; add needs / sets to cut paths.",
          ];
    return {
        coverage: gen.list.length <= SAFETY_NET_MAX ? Object.fromEntries(
            (["all", "pair", "min"] as const).map(mode => [mode, `Paths ${a.pick(mode).length}/${gen.list.length} listed. ` + coverageLines(a.pick(mode), gen, mode)[0]])
        ) : undefined,
        steps: flow.steps.length,
        capped: gen.capped,
        counts,
        ms: Date.now() - t0,
        issues: [
            ...broken,
            ...limit,
            ...(a.complete
                ? []
                : ["INFO: a very big flow: these counts are what a quick search found; the full search runs when you press a button."]),
            ...reading,
            ...a.issues()
                .slice(0, 3)
                .map((i) => (i.lv === "err" ? "ERROR: " : "WARN: ") + i.msg),
        ],
    };
}

/**
 * Several flows as one preview (several flow notes selected): the counts and steps added
 * up, since each note is drawn by itself, and every message saying which note it is of.
 */
export function addPreviews(list: ReturnType<typeof previewOfFlow>[]) {
    const read = list.flatMap((p) => (p.counts ? [p.counts] : []));
    const sum = (m: "all" | "pair" | "min") => read.reduce((n, c) => n + c[m], 0);
    return {
        steps: list.reduce((n, p) => n + p.steps, 0),
        capped: list.some((p) => p.capped),
        counts: read.length ? { all: sum("all"), pair: sum("pair"), min: sum("min") } : null,
        ms: list.reduce((n, p) => n + p.ms, 0),
        issues: list.flatMap((p, k) => p.issues.map((t) => t.replace(/^((?:ERROR|WARN|INFO): )?/, `$1Note ${k + 1}: `))),
    };
}
