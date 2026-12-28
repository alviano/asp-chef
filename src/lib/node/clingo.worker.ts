/*
 * clingo in a worker thread of Node (the same code as the web worker of the browser), so that a run can be stopped
 * at its timeout by terminating the worker. Started by `node_clingo_run` (runner.ts) with the path of clingo.wasm.
 */
import child_process from 'node:child_process';
import { parentPort, workerData } from 'node:worker_threads';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { init } from '../clingo.module';

const { wasm_path } = workerData as { wasm_path: string };

// Emscripten implements system() with this function: os.execute() of Lua, in the program of a recipe, would run commands
// with the rights of the user. Replaced in this thread only (each thread has its own modules): every command fails.
child_process.spawnSync = (() => ({ status: 126, signal: null })) as unknown as typeof child_process.spawnSync;

const load_templates = async () => JSON.parse(await readFile(join(dirname(wasm_path), 'templates.json'), 'utf8'));

// the Emscripten module is next to clingo.wasm: loaded by path, not bundled
const run = Promise.all([
    import(/* @vite-ignore */ pathToFileURL(wasm_path.replace(/wasm$/, 'js')).href),
    readFile(wasm_path),
]).then(([{ default: clingo }, wasmBinary]) => init(clingo, load_templates, { wasmBinary }));

parentPort!.on('message', async ({ program, number, options }) => {
    try {
        parentPort!.postMessage({ result: await (await run)(program, number, options) });
    } catch (error) {
        parentPort!.postMessage({ error: String(error) });
    }
});
