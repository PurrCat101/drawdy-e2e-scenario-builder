// DRV-62: what runs in the worker. Bundled as text by `npm run gen:worker` into
// src/workerScript.ts (Drawdy builds the extension with esbuild alone, so the bundle is
// committed, and a test fails while it is behind its sources).

import { pickJob, type PickRequest, type PickResult } from "../core/job";

export type FromWorker = { ok: true; result: PickResult } | { ok: false; error: string };

const scope = globalThis as unknown as { onmessage: ((e: { data: PickRequest }) => void) | null; postMessage: (m: FromWorker) => void };
scope.onmessage = (e) => {
    try {
        scope.postMessage({ ok: true, result: pickJob(e.data) });
    } catch (err) {
        scope.postMessage({ ok: false, error: String((err as Error)?.message ?? err) });
    }
};
