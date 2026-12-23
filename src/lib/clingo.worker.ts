// adapted from clingo-wasm

import {init} from "$lib/clingo.module";

let run;

async function initRun(wasmUrl?: string) {
    run = await init({
        locateFile(path) {
            if (wasmUrl) {
                return wasmUrl;
            }
            if (path.endsWith(".wasm")) {
                return `${location.origin}/dist/clingo.wasm`;
            }
            return path;
        },
    });
}

onmessage = async (event) => {
    const message = event.data;

    // loading is a separate request: it does not count toward the timeout of a run, and its failure is reported
    if (message.type === "init") {
        try {
            await initRun();
            postMessage({type: "ready"});
        } catch (error) {
            postMessage({type: "error", error: String(error)});
        }
    } else if (message.type === "run") {
        postMessage({type: "result", result: run(...message.args)});
    }
};

export {};