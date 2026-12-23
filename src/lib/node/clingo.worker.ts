/*
 * clingo in a worker thread of Node (the same module as the web worker of the browser), so that a run can be stopped
 * at its timeout by terminating the worker. Started by `node_clingo_run` (runner.ts) with the path of clingo.wasm.
 */
import { parentPort, workerData } from 'node:worker_threads';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { init } from '../clingo.module';

const { wasm_path } = workerData as { wasm_path: string };

// the Emscripten module uses require() and __dirname when it runs in Node, which ES modules do not have
(globalThis as any).require ??= createRequire(wasm_path);  // not import.meta.url: in tests, this is bundled as CommonJS
(globalThis as any).__dirname ??= dirname(wasm_path);

const run = readFile(wasm_path).then(wasmBinary => init({ wasmBinary } as any));

parentPort!.on('message', async ({ program, number, options }) => {
    try {
        parentPort!.postMessage({ result: (await run)(program, number, options) });
    } catch (error) {
        parentPort!.postMessage({ error: String(error) });
    }
});
