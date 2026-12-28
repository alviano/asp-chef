// what the web workers of clingo do (clingo.worker.ts and clingo64.worker.ts; see Utils.clingo_run)
import { init, type Loaders, type RunFunction } from '$lib/clingo.module';
import type { Theory } from '$lib/core/theories';
import templates_url from '$lib/clingo6/templates.json?url';

/** The time to load something is not of the run that needs it: its timeout waits (see Utils._clingo_run_in_worker). */
async function loading<T>(load: () => Promise<T>): Promise<T> {
    postMessage({ type: 'loading' });
    try {
        return await load();
    } finally {
        postMessage({ type: 'loaded' });
    }
}

const load_templates = () => loading(async () => {
    const response = await fetch(templates_url);
    if (!response.ok) {
        throw new Error(`status ${response.status}`);
    }
    return response.json();
});

/**
 * `theories` has the URLs of the engines with their solvers. There is not an `import()` of the files, that in a web worker of Vite
 * would need modules (worker.format) for all the workers.
 */
export function serve(clingo: Parameters<typeof init>[0], theories: Record<Theory, { js: string, wasm: string }>) {
    let run: RunFunction;
    const load_theory = ({ js, wasm }: { js: string, wasm: string }) => async () => {
        const { default: factory }: { default: typeof clingo } = await loading(() => import(/* @vite-ignore */ new URL(js, self.location.href).href));
        // the factory downloads the wasm
        return { factory: (params?: Record<string, unknown>) => loading(() => factory(params)), params: { locateFile: () => wasm } };
    };
    const loaders: Loaders = { templates: load_templates, theories: { dl: load_theory(theories.dl), clingcon: load_theory(theories.clingcon), lpx: load_theory(theories.lpx) } };

    onmessage = async (event) => {
        const message = event.data;

        // loading is a separate request: it does not count toward the timeout of a run, and its failure is reported
        try {
            if (message.type === 'init') {
                run = await init(clingo, loaders);
                postMessage({ type: 'ready' });
            } else if (message.type === 'run') {
                const [program, number, options] = message.args;
                postMessage({ type: 'result', result: await run(program, number, options) });
            }
        } catch (error) {
            postMessage({ type: 'error', error: String(error) });
        }
    };
}
