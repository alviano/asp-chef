/*
 * MiniZinc in Node: the WebAssembly build of its package, as in the browser (the package itself, in Node, runs a
 * native MiniZinc, that the user would have to install). That build starts web workers: here they are threads of Node.
 */
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker as NodeWorker } from 'node:worker_threads';

// What minizinc-worker.js expects of a web worker. It must not find `process`: it would look for its files as in Node.
const WORKER = `
const { parentPort, workerData } = require('node:worker_threads');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInThisContext } = require('node:vm');
const code = readFileSync(join(workerData, 'minizinc-worker.js'), 'utf8');
let ready = false;
const { error } = console;
console.error = (...args) => {      // the only sign of a failed start: made an error of this thread
    if (ready) error(...args); else setImmediate(() => { throw args[0]; });
};
globalThis.self = globalThis;
globalThis.WorkerGlobalScope = class {};
globalThis.location = new URL('file:///');
globalThis.postMessage = (message) => { ready ||= message.type === 'ready'; parentPort.postMessage(message); };
globalThis.addEventListener = (type, listener) => { if (type === 'message') parentPort.on('message', (data) => listener({ data })); };
globalThis.fetch = async (url) => new Response(readFileSync(join(workerData, String(url).split('/').pop())), {
    headers: { 'content-type': String(url).endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' },
});
delete globalThis.process;
runInThisContext(code, { filename: 'minizinc-worker.js' });
`;

let minizinc: Promise<any> | undefined;

/** The module of MiniZinc, with its workers started. */
export function load_minizinc(): Promise<any> {
    minizinc ??= (async () => {
        const folder = dirname(createRequire(import.meta.url).resolve('minizinc/minizinc-worker.js'));

        let fail: (error: Error) => void;
        const failed = new Promise<never>((_resolve, reject) => { fail = reject; });
        failed.catch(() => { /* reported below, if while starting */ });

        /** The part of the Worker of browsers used by minizinc.mjs. */
        class WebWorker {
            onmessage: ((event: { data: any }) => void) | null = null;
            private readonly worker = new NodeWorker(WORKER, { eval: true, workerData: folder });

            constructor() {
                this.worker.on('error', (error) => fail(new Error(`Cannot start MiniZinc: ${error.message ?? error}`)));
                this.worker.on('message', (data) => {
                    if (data.type === 'ready') {
                        this.worker.unref();    // an idle worker does not keep the process alive
                    }
                    this.onmessage?.({ data });
                });
            }
            addEventListener(type: string, listener: (event: { data: any }) => void, options?: { once?: boolean }) {
                this.worker[options?.once ? 'once' : 'on'](type, (data) => listener({ data }));
            }
            postMessage(message: unknown) {
                this.worker.postMessage(message);
            }
            terminate() {
                void this.worker.terminate();
            }
        }
        (globalThis as any).Worker ??= WebWorker;    // Node has none

        const module = await import(/* @vite-ignore */ pathToFileURL(join(folder, 'minizinc.mjs')).href);
        // addresses for the fetch of the worker, above (for file: ones it would use XMLHttpRequest)
        const options = { numWorkers: 1, wasmURL: 'package:/minizinc.wasm', dataURL: 'package:/minizinc.data' };
        await Promise.race([module.init(options), failed]);
        return module;
    })();
    return minizinc;
}
