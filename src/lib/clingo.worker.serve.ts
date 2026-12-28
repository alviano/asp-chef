// what the web workers of clingo do (clingo.worker.ts and clingo64.worker.ts; see Utils.clingo_run)
import { init, type RunFunction } from '$lib/clingo.module';
import templates_url from '$lib/clingo6/templates.json?url';

async function load_templates() {
    const response = await fetch(templates_url);
    if (!response.ok) {
        throw new Error(`status ${response.status}`);
    }
    return response.json();
}

export function serve(clingo: Parameters<typeof init>[0]) {
    let run: RunFunction;

    onmessage = async (event) => {
        const message = event.data;

        // loading is a separate request: it does not count toward the timeout of a run, and its failure is reported
        try {
            if (message.type === 'init') {
                run = await init(clingo, load_templates);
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
