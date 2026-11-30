// Builds the worker script alone, as one self-running script (iife): `npm run gen:worker`
// turns dist-worker/worker.js into the string src/workerScript.ts.

import { defineConfig } from "vite";

export default defineConfig({
    appType: "custom",
    build: {
        outDir: "dist-worker",
        emptyOutDir: true,
        target: "es2022",
        minify: true,
        lib: { entry: "src/worker/entry.ts", formats: ["iife"], name: "E2EWorker", fileName: () => "worker.js" },
    },
});
