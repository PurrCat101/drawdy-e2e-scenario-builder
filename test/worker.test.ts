import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFlowText } from "../src/core/syntax";
import { pickJob, rehydrate, type PickRequest } from "../src/core/job";
import { runPick, type Connect } from "../src/pickWorker";
import { WORKER_SCRIPT, WORKER_SOURCES_HASH } from "../src/workerScript";
// @ts-ignore plain script
import { sourcesHash } from "../scripts/gen-worker.mjs";

const TEXT = "1. Open\n2. Pick {a | b | c}\n3. Pay {card | cash}\n4. Done";
const req = (mode: PickRequest["mode"]): PickRequest => ({ flow: parseFlowText(TEXT).flow, mode, budgetMs: 1000, limit: 1000 });

test("DRV-81: the generated worker script matches the sources (run npm run gen:worker)", () => {
    assert.equal(WORKER_SOURCES_HASH, sourcesHash());
});

test("DRV-81: the worker script answers like the driver does", async () => {
    for (const mode of ["all", "pair", "min"] as const) {
        const r = req(mode);
        let reply: any;
        const fakeSelf: any = { postMessage: (m: unknown) => (reply = m) };
        new Function("self", "globalThis", "postMessage", `${WORKER_SCRIPT}\n;(self.onmessage||globalThis.onmessage)({data:${JSON.stringify(r)}});`)(
            fakeSelf, fakeSelf, fakeSelf.postMessage
        );
        assert.equal(reply?.ok, true, JSON.stringify(reply));
        const here = pickJob(r);
        assert.deepEqual(reply.result.items, here.items);
        assert.equal(rehydrate(r.flow, reply.result.items).length, rehydrate(r.flow, here.items).length);
    }
});

test("DRV-81: without a worker the same answer is worked out here", async () => {
    const r = req("pair");
    const none: Connect = () => {
        throw new Error("no worker");
    };
    assert.deepEqual((await runPick(r, none)).items, pickJob(r).items);
    const broken: Connect = (_rx, bad) => ({ post: () => bad(new Error("x")), close() {} });
    assert.deepEqual((await runPick(r, broken)).items, pickJob(r).items);
});

test("DRV-81: a worker's answer is used and the worker is ended", async () => {
    let closed = 0;
    const fake = pickJob(req("all"));
    const ok: Connect = (rx) => ({ post: () => rx({ ok: true, result: fake }), close: () => void closed++ });
    assert.equal(await runPick(req("all"), ok), fake);
    assert.equal(closed, 1);
    const bad: Connect = (rx) => ({ post: () => rx({ ok: false, error: "boom" }), close() {} });
    await assert.rejects(runPick(req("all"), bad), /boom/);
});

test("DRV-81: a worker that never answers is stopped with a reason", async () => {
    let closed = 0;
    const silent: Connect = () => ({ post() {}, close: () => void closed++ });
    await assert.rejects(runPick(req("all"), silent, 20), /was stopped/);
    assert.equal(closed, 1);
});

test("DRV-81: cancelling closes an active copy worker once", async () => {
    const { cancelPicks } = await import("../src/pickWorker.ts");
    let closed = 0;
    const answer = runPick(req("pair"), () => ({ post() {}, close() { closed++; } }));
    cancelPicks();
    cancelPicks();
    await assert.rejects(answer, /cancelled/);
    assert.equal(closed, 1);
});
