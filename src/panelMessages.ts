import { linkedSource, regenerate } from "./regenerate";
import { cancelPicks } from "./pickWorker";
import { modeOr, type Flow, type Mode } from "./core/flow";
import { hasMarker } from "./core/syntax";
import { addPreviews, previewOf, previewOfFlow } from "./core/preview";
import { templateById } from "./core/templates";
import { isBusy, setBusy } from "./host";
import { toPanel } from "./webview";
import { readSelection, tableCount, type Picked } from "./selection";
import { abortCapture, cancelPlacement, endCapture, placeAutomatically, startCapture } from "./placement";
import {
    actionBoard,
    actionFlow,
    addTemplateNote,
    copyAction,
    copyDecisionAction,
    copyStepsAction,
    decisionAction,
    decisionHtmlAction,
    drawFromText,
    stepsListAction,
    tableAction,
    flowCardsAction,
} from "./actions";

/** Messages from the panel's page: live counts, what is selected, and the button presses. */

/** What is selected on the board that has counts of its own: flow notes, or a stored flow. */
type Source = { id: string; text: string; from: "note" | "notes" | "frame"; count: () => object };

/**
 * The selection whose counts the panel is showing; null when the panel shows the counts
 * of its own paste box.
 */
let shown: string | null = null;
/** The selected source, and its text at the last look: counted once it holds still. */
let pending: { id: string; text: string } | null = null;

/** A fresh start (the driver was activated): nothing is being shown or waited for. */
export function resetNoteState() {
    shown = null;
    pending = null;
}

const noteSource = (flows: Picked[]): Source => ({
    id: flows.map((p) => p.id).join(" "),
    text: flows.map((p) => p.text).join("\u0000"),
    from: flows.length === 1 ? "note" : "notes",
    count: () => (flows.length === 1 ? previewOf(flows[0].text) : addPreviews(flows.map((p) => previewOf(p.text)))),
});

const frameSource = (el: Picked | undefined, flow: Flow | undefined): Source | null =>
    el && flow?.steps?.length ? { id: el.id, text: JSON.stringify(flow), from: "frame", count: () => previewOfFlow(flow) } : null;

/** Messages from the panel's page. */
export async function onPanelMessage(m: any) {
    if (!m || typeof m !== "object") return;
    if (m.type === "cancelCopy") { cancelPicks(); return; }
    if (m.type === "preview") {
        // a selected flow note or frame wins over the paste box, as it does for the buttons
        if (shown !== null) return;
        const p = previewOf(String(m.text ?? ""));
        await toPanel({ type: "counts", ...p });
        return;
    }
    if (m.type === "pull") {
        const sel = await readSelection();
        const texts = sel
            .filter((p) => p.text.trim() && !p.meta?.kind && hasMarker(p.text))
            .map((p) => p.text);
        if (texts.length) await toPanel({ type: "fill", text: texts[0] });
        else
            await toPanel({
                type: "status",
                text: "No selected note starts with @builder",
                bad: true,
            });
        return;
    }
    if (m.type === "template") {
        const t = templateById(m.id);
        if (!t) return;
        if (isBusy()) {
            await toPanel({ type: "status", text: "Busy, please wait" });
            return;
        }
        setBusy(true);
        try {
            // a new press replaces a block still waiting to be placed
            await cancelPlacement();
            if (m.place === "hand") startCapture();
            await toPanel({ type: "status", text: await endCapture(await addTemplateNote(t)) });
        } catch (e) {
            abortCapture();
            await toPanel({ type: "status", text: "Error: " + String(e), bad: true });
        } finally {
            setBusy(false);
        }
        return;
    }
    if (m.type === "target") {
        // what is selected on the board, so the panel can say what its buttons will use
        if (isBusy()) return;
        const sel = await readSelection();
        const table = sel.find((p) => typeof p.meta?.tsv === "string");
        const frame = sel.find((p) => p.meta?.e2eScenarios && p.meta?.flow);
        const notes = sel.filter((p) => p.meta?.kind === "scenario");
        const flows = sel.filter((p) => !p.meta?.kind && p.text.trim() && hasMarker(p.text));
        const flowFrame = sel.find((p) => p.meta?.e2eFlow);
        let kind = "none";
        let n = 0;
        const page = sel.find((p) => p.meta?.e2eDecisionPage);
        if (page) [kind, n] = ["decisionpage", Number(page.meta.scenarios ?? 0)];
        else if (table) [kind, n] = ["table", tableCount(table.meta)];
        else if (frame) [kind, n] = ["frame", Number(frame.meta.count ?? 0)];
        else if (notes.length) [kind, n] = ["scenarios", notes.length];
        else if (flows.length) [kind, n] = ["flows", flows.length];
        else if (flowFrame) [kind, n] = ["flowframe", 1];
        const link = sel.length === 1 ? await linkedSource(sel[0]) : undefined;
        await toPanel({ type: "target", kind, n, ...(link ? { linked: link.state, frameId: sel[0].id } : {}) });
        // counts and flow problems for what the draw buttons would use
        const source =
            kind === "flows" ? noteSource(flows)
            : kind === "flowframe" ? frameSource(flowFrame, flowFrame?.meta.e2eFlow)
            : kind === "frame" ? frameSource(frame, frame?.meta.flow)
            : kind === "decisionpage" ? frameSource(page, page?.meta.flow)
            : null;
        if (source) {
            const { id, text, from } = source;
            const key = id + "\n" + text;
            if (key !== shown) {
                // a newly selected one is counted at once; a note being typed in is
                // counted when its text holds still for one poll, not on every key
                const fresh = !pending || pending.id !== id;
                const still = pending && pending.id === id && pending.text === text;
                pending = { id, text };
                if (fresh || still) {
                    shown = key;
                    await toPanel({ type: "counts", from, ...source.count() });
                } else await toPanel({ type: "counting" });
            }
        } else {
            pending = null;
            if (shown !== null) {
                shown = null;
                await toPanel({ type: "recount" });
            }
        }
        return;
    }
    if (m.type === "place") {
        // the panel's buttons while a block is held: draw it automatically, or give up
        if (isBusy()) return;
        const text = m.how === "auto" ? await placeAutomatically() : await cancelPlacement();
        if (text) await toPanel({ type: "status", text, bad: /^Could not/.test(text) });
        return;
    }
    if (m.type !== "action") return;
    if (isBusy()) {
        await toPanel({ type: "status", text: "Busy, please wait" });
        return;
    }
    setBusy(true);
    try {
        const text = String(m.text ?? "").trim();
        const uiMode: Mode = modeOr(m.mode, "pair");
        let status = "";
        // a new press replaces a block still waiting to be placed
        await cancelPlacement();
        if (m.action === "regenerate") {
            const result = await regenerate(await readSelection(), m.token);
            await toPanel({ type: result.token ? "review" : "status", token: result.token, text: result.summary });
            return;
        }
        if (m.place === "hand") startCapture();
        // something selected on the board wins over the text left in the panel
        const picked = await readSelection();
        const usable = picked.some(
            (p) =>
                p.meta?.kind === "scenario" ||
                p.meta?.e2eFlow ||
                p.meta?.e2eScenarios ||
                (p.text.trim() && hasMarker(p.text))
        );
        if (m.action === "flowcards") {
            status = await flowCardsAction(text, uiMode);
        } else if (m.action === "table") {
            status = await tableAction(text, uiMode);
        } else if (m.action === "stepslist") {
            status = await stepsListAction(text, uiMode);
        } else if (m.action === "decision") {
            status = await decisionAction(text, uiMode);
        } else if (m.action === "decisionhtml") {
            status = await decisionHtmlAction(text, uiMode);
        } else if (m.action === "gherkin" || m.action === "copy" || m.action === "copydecision" || m.action === "copysteps") {
            const copy = m.action === "copy" ? copyAction : m.action === "copydecision" ? copyDecisionAction : copyStepsAction;
            status = m.action === "gherkin" ? await copyAction(text, uiMode, true) : await copy(text, uiMode);
            if (!status) {
                abortCapture(); // a copy draws nothing
                return; // the panel reports the result itself: a status would wipe it
            }
        } else if (text && !usable) {
            status = await drawFromText(
                m.action === "flow" || m.action === "flowonly" ? "flow" : m.action === "scenarios" ? "scenarios" : "board",
                text,
                uiMode
            );
        } else {
            // nothing typed: use what is selected on the board (notes, scenario notes, frames)
            const sel = await readSelection();
            if (!sel.length) {
                status = "Write a flow in the box first, or select a note on the board";
            } else {
                // DRV-60: "flowonly" is the Flow + Scenarios button of a scenario note: the flow, no test steps
                status =
                    m.action === "flow" || m.action === "flowonly"
                        ? await actionFlow(sel, m.action === "flow")
                        : await actionBoard(sel, uiMode, m.action !== "scenarios");
            }
        }
        const shown = await endCapture(status);
        await toPanel({ type: "status", text: shown, bad: /^(Could not|Write a flow|Select|Cannot)/.test(shown) });
    } catch (e) {
        abortCapture();
        await toPanel({ type: "status", text: "Error: " + String(e), bad: true });
    } finally {
        setBusy(false);
    }
}
