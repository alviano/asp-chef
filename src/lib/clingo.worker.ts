// clingo in a web worker (see Utils.clingo_run)
import { init, type RunFunction } from '$lib/clingo.module';
// by path: the package exports only its own workers. Its clingo.wasm is served with a hash in its name (Vite handles the
// URL in the module), so that it always matches this code, also in pages opened before an update.
import clingo from '../../node_modules/clingo-wasm/dist/clingo.js';

let run: RunFunction;

onmessage = async (event) => {
    const message = event.data;

    // loading is a separate request: it does not count toward the timeout of a run, and its failure is reported
    try {
        if (message.type === 'init') {
            run = await init(clingo);
            postMessage({ type: 'ready' });
        } else if (message.type === 'run') {
            const [program, number, options] = message.args;
            postMessage({ type: 'result', result: await run(program, number, options) });
        }
    } catch (error) {
        postMessage({ type: 'error', error: String(error) });
    }
};

export {};
