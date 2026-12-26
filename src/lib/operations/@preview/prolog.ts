// SWI Prolog in WebAssembly. Its programs can run JavaScript, with := and js_script/2 of library(wasm), where it runs:
// in the browser it must be a web worker (prolog.worker.ts), as the page can read the API keys and tokens. In Node,
// JavaScript and commands are not available to them (tested in runner.test.ts).

import { computed2term } from '$lib/core/decimals';

/** The answers to a query, as the terms of an atom. */
export async function answer(program: string, query: string): Promise<(string | number)[][]> {
    // swipl-wasm is large: loaded when the operation runs, not when the app starts
    const { default: SWIPL } = await import("swipl-wasm");
    const swipl = await SWIPL({ arguments: ["-q"] });
    // any: the declarations of swipl-wasm lack load_string(), Query.close() and the iteration of queries
    const prolog = swipl.prolog as any;

    // 2.0 would be 2: a float with an integer value is an object, that is used as a number everywhere else
    const get_float = prolog.get_float.bind(prolog);
    prolog.get_float = (term: unknown) => {
        const value = get_float(term);
        return Number.isInteger(value) ? Object(value) : value;
    };

    await prolog.load_string(program);

    const q = prolog.query(query);
    const sol = [];

    for await (const res of q) {
        // Create a clean copy of the bindings object
        // removing internal properties like '$tag'
        const keys = Object.keys(res)
            .filter(variable => variable !== "$tag")
            .sort();

        sol.push(keys.map(key => {
            const val = res[key];

            if (typeof val === 'number' || val instanceof Number) {
                return computed2term(Number(val), typeof val !== 'number');
            }

            return JSON.stringify(val);
        }));
    }

    q.close();

    return sol;
}
