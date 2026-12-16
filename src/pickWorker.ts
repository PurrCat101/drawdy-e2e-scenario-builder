// DRV-81: Copy's walk of up to 20,000 paths runs in a worker of the extension's own, so it
// never stalls the driver that every extension of the page shares. Without a worker (the
// browser has none, or it will not start) the same work runs in the driver, as before.

import { pickJob, type PickRequest, type PickResult } from "./core/job";
import type { FromWorker } from "./worker/entry";
import { WORKER_SCRIPT } from "./workerScript";

/** One worker's end: `post` sends the request, `close` ends the worker. */
export type Port = { post: (req: PickRequest) => void; close: () => void };
/** Starts a worker; `receive` gets its answer, `broken` is called when it cannot run. */
export type Connect = (receive: (m: FromWorker) => void, broken: (err: unknown) => void) => Port;

/** Longest a worker may take, in ms, whatever the budget: past it the press is answered with the reason. */
export const WORKER_TIMEOUT_MS = 60_000;

/** A worker from the script as a blob: URL. Throws when the browser cannot. */
const blobWorker: Connect = (receive, broken) => {
    if (typeof Worker !== "function" || typeof Blob !== "function" || typeof URL?.createObjectURL !== "function") throw new Error("no worker here");
    const url = URL.createObjectURL(new Blob([WORKER_SCRIPT], { type: "text/javascript" }));
    const worker = new Worker(url);
    worker.onmessage = (e: MessageEvent<FromWorker>) => receive(e.data);
    worker.onerror = (e) => {
        e.preventDefault();
        broken(new Error(e.message || "the worker failed"));
    };
    worker.onmessageerror = () => broken(new Error("a message from the worker could not be read"));
    return {
        post: (req) => worker.postMessage(req),
        close: () => {
            worker.terminate();
            URL.revokeObjectURL(url);
        },
    };
};

/**
 * What `mode` picks for a flow, worked out in a fresh worker that ends with the answer.
 * Falls back to working it out here when no worker can start or it breaks; a worker that
 * answers nothing for WORKER_TIMEOUT_MS is ended and the press is answered with that.
 */
const running = new Set<() => void>();
export function cancelPicks() {
    for (const cancel of running) cancel();
}

export function runPick(req: PickRequest, connect: Connect = blobWorker, timeoutMs = WORKER_TIMEOUT_MS): Promise<PickResult> {
    return new Promise((resolve, reject) => {
        let port: Port | null = null;
        let done = false;
        const finish = (fn: () => void) => {
            if (done) return;
            done = true;
            running.delete(cancel);
            clearTimeout(timer);
            try {
                port?.close();
            } catch {
                /* already ended */
            }
            fn();
        };
        const here = () =>
            finish(() => {
                try {
                    resolve(pickJob(req));
                } catch (e) {
                    reject(e);
                }
            });
        const cancel = () => finish(() => reject(new Error("Copy cancelled")));
        running.add(cancel);
        const timer = setTimeout(() => finish(() => reject(new Error(`the walk took more than ${timeoutMs / 1000} s and was stopped`))), timeoutMs);
        try {
            port = connect(
                (m) => finish(() => (m.ok ? resolve(m.result) : reject(new Error(m.error)))),
                () => here()
            );
            port.post(req);
        } catch {
            here();
        }
    });
}
