/*
 * clingo in a worker thread of Node (the same code as the web worker of the browser), so that a run can be stopped
 * at its timeout by terminating the worker. Started by `node_clingo_run` (runner.ts) with the path of clingo.wasm.
 */
import child_process from 'node:child_process';
import { parentPort, workerData } from 'node:worker_threads';
import { readFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { init } from '../clingo.module';

const { wasm_path } = workerData as { wasm_path: string };

// Emscripten implements system() with this function: os.execute() of Lua, in the program of a recipe, would run commands
// with the rights of the user. Replaced in this thread only (each thread has its own modules): every command fails.
child_process.spawnSync = (() => ({ status: 126, signal: null })) as unknown as typeof child_process.spawnSync;

const load_templates = async () => JSON.parse(await readFile(join(dirname(wasm_path), 'templates.json'), 'utf8'));

/** The Emscripten module is next to its wasm: loaded by path, not bundled. */
async function load_engine(path: string) {
    const { default: factory } = await import(/* @vite-ignore */ pathToFileURL(path.replace(/wasm$/, 'js')).href);
    return { factory, params: { locateFile: () => pathToFileURL(path).href } };
}
// next to clingo.wasm there is clingo-dl.wasm, and next to clingo64.wasm clingo-dl64.wasm
const load_theory = (name: string) => () => load_engine(join(dirname(wasm_path), basename(wasm_path).replace('clingo', name)));

const run = load_engine(wasm_path).then(({ factory, params }) =>
    init(factory, { templates: load_templates, theories: { dl: load_theory('clingo-dl'), clingcon: load_theory('clingcon'), lpx: load_theory('clingo-lpx') } }, params));

parentPort!.on('message', async ({ program, number, options }) => {
    try {
        parentPort!.postMessage({ result: await (await run)(program, number, options) });
    } catch (error) {
        parentPort!.postMessage({ error: String(error) });
    }
});
