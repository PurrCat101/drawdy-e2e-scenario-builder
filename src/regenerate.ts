import type { DrawdyElementSchema } from "@drawdy/driver-protocol";
import { analyze } from "./core/analysis";
import { modeOr, type Flow } from "./core/flow";
import { limitNotes, tooManyElements } from "./core/limits";
import { flowKey } from "./core/stored";
import { hasMarker, parseFlowText } from "./core/syntax";
import { scenarioRows } from "./core/testSteps";
import { scenarioFlow } from "./core/scenarioFlow";
import { generateId, run } from "./host";
import { renderFlow } from "./render";
import { renderScenarios } from "./scenarioBoard";
import { readElements, type Picked } from "./selection";

type Output = { frameId: string; elements: DrawdyElementSchema[]; labels?: { arrowId: string; text: string }[] };
type Link = { owner: string; source: string; children: [string, string][] };

export function linkOutput(out: Output, source?: string) {
    if (!source) return;
    const labels = new Map(out.labels?.map(l => [l.arrowId, l.text]));
    const children = out.elements.slice(1).map(e => {
        const id = e.drawdyElementId!;
        const text = labels.get(id) ?? ("text" in e ? String(e.text ?? "") : "");
        return [id, text] as [string, string];
    });
    const frame = out.elements[0];
    frame.meta!.link = { owner: out.frameId, source, children } satisfies Link;
}

export async function linkedSource(frame: Picked) {
    const link: Link = frame.meta.link;
    if (!link || link.owner !== frame.id || !(frame.meta.e2eFlow || frame.meta.e2eScenarios)) return;
    const [note] = await readElements([link.source]);
    if (!note || !hasMarker(note.text) || note.meta.kind) return { state: "Source unavailable" };
    const parsed = parseFlowText(note.text);
    const old: Flow = frame.meta.e2eFlow ?? frame.meta.flow;
    const changed = flowKey(old) !== flowKey(parsed.flow) ||
        !!(frame.meta.e2eScenarios && parsed.mode && parsed.mode !== frame.meta.mode);
    return { state: changed ? "Outdated" : "Up to date", parsed, old, link };
}

async function checkMembers(id: string, link: Link) {
    const r = await run("command:scene:get-drawdy-elements", { properties: ["frameId", "text"] });
    if (r.error || !r.value?.drawdyElements) throw new Error(r.error || "Cannot verify frame");
    const members: Picked[] = r.value.drawdyElements.filter((e: Picked) => e.frameId === id);
    const expected = new Map(link.children);
    if (members.length !== expected.size || members.some(e => expected.get(e.id) !== (e.text ?? "")))
        throw new Error("Frame contents changed. Draw a new frame to keep your edits.");
    return members.map(e => e.id);
}

export function diffRows(before: string[], after: string[]) {
    const pool = new Map<string, number>();
    for (const row of before) pool.set(row, (pool.get(row) ?? 0) + 1);
    let kept = 0;
    for (const row of after) {
        const n = pool.get(row) ?? 0;
        if (n) { kept++; pool.set(row, n - 1); }
    }
    return `+${after.length - kept} added, −${before.length - kept} removed, ${kept} unchanged`;
}

let review: { key: string; token: string } | undefined;
export async function regenerate(sel: Picked[], token?: string) {
    const frame = sel[0];
    const src = sel.length === 1 && await linkedSource(frame);
    if (!src || !src.parsed) throw new Error("Select one original linked frame with a readable source");
    const { parsed, old, link } = src;
    const { flow } = parsed;
    const a = analyze(flow);
    const issue = a.issues().find(i => i.lv === "err");
    if (!flow.steps.length || parsed.warnings.length || issue || !a.complete || a.gen.pairsComplete === false)
        throw new Error(parsed.warnings[0] || issue?.msg || "Cannot regenerate from incomplete analysis");
    const mode = parsed.mode ?? modeOr(frame.meta.mode, "pair");
    const origin: [number, number] = [frame.x, frame.y];
    const scenarios = !!frame.meta.e2eScenarios;
    const shown = a.pick(mode);
    const out: Output = scenarios
        ? renderScenarios({ flow, mode, shown, gen: a.gen, issues: a.issues(), counts: a.counts(), generateId, origin })
        : renderFlow(flow, generateId, origin);
    const limit = tooManyElements(out.elements.length);
    if (limit) throw new Error(limit);
    const replacement = out.elements[0];
    if (replacement.type !== "frame") throw new Error("Missing replacement frame");
    const { width, height } = replacement;
    const grows = width > frame.width || height > frame.height;
    const ids = await checkMembers(frame.id, link);
    const keys = (f: Flow, m: typeof mode) => analyze(f).pick(m).map(sc =>
        JSON.stringify([sc.type, sc.pri, scenarioRows(scenarioFlow(f, sc.path.map(v => [v.i, v.c?.id ?? null])))]));
    const before = scenarios ? keys(old, modeOr(frame.meta.mode, mode)) : old.steps.map(s => JSON.stringify(s));
    const after = scenarios ? keys(flow, mode) : flow.steps.map(s => JSON.stringify(s));
    const key = JSON.stringify([frame.id, link, origin, flow, mode, before, after]);
    if (!token || review?.token !== token || review.key !== key) {
        review = { key, token: generateId() };
        return { token: review.token, summary: (scenarios ? "Scenarios" : "Steps") + ": " + diffRows(before, after) +
            (grows ? ". Frame grows and may overlap nearby items." : "") +
            (scenarios ? " " + limitNotes(a, mode).join(" ") : "") };
    }
    review = undefined;
    linkOutput(out, link.source);
    const add = await run("command:scene:add-drawdy-elements", { elements: out.elements });
    if (add.error) throw new Error(add.error);
    try {
        if (out.labels?.length) {
            const upd = await run("command:scene:update-drawdy-elements", {
                updates: out.labels.map(l => ({ drawdyElementId: l.arrowId, properties: { text: l.text } }))
            });
            if (upd.error) throw new Error(upd.error);
        }
        await checkMembers(out.frameId, out.elements[0].meta!.link);
        await checkMembers(frame.id, link);
        const latest = await linkedSource(frame);
        if (JSON.stringify(latest?.parsed) !== JSON.stringify(parsed)) throw new Error("Source changed. Review again.");
    } catch (e) {
        const cleanup = await run("command:scene:remove-drawdy-elements", {
            drawdyElementIds: out.elements.map(e => e.drawdyElementId!)
        });
        if (cleanup.error || cleanup.value?.removed !== out.elements.length)
            throw new Error("Original kept. Check for partial new elements. " + String(e));
        throw e;
    }
    const removed = await run("command:scene:remove-drawdy-elements", { drawdyElementIds: [...ids, frame.id] });
    if (removed.error || removed.value?.removed !== ids.length + 1)
        throw new Error("New frame created. Check the old frame for remaining elements.");
    return { summary: "Frame regenerated" };
}
