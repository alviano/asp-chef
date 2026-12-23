import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atom} from "$lib/core/atoms";
import {Base64} from "js-base64";

export const operation = "@preview/SWI Prolog";
export const default_extra_options = {
    program_predicate: Option("__program__", "Predicate containing the SWI Prolog program (a Base64-encoded string, possibly with Mustache queries)", "predicate_name"),
    query_predicate: Option("__query__", "Predicate containing the SWI Prolog query (a Base64-encoded string, possibly with Mustache queries)", "predicate_name"),
    output_predicate: Option("__answer__", "Predicate to store the answers to the given query", "predicate_name"),
    multistage: Option(false, "Reiterated expansion of Mustache queries in content", "boolean"),
};

async function answer(program, query) {
    // swipl-wasm is large: loaded when the operation runs, not when the app starts
    const { default: SWIPL } = await import("swipl-wasm");
    const swipl = await SWIPL({ arguments: ["-q"] });
    // any: the declarations of swipl-wasm lack load_string(), Query.close() and the iteration of queries
    const prolog = swipl.prolog as any;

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

            if (typeof val === 'number') {
                if (Number.isInteger(val)) {
                    return val;
                }
                return `real("${val}")`;
            }

            return JSON.stringify(val);
        }));
    }

    q.close();

    return sol;
}

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const res = [];
    for (const part of input) {
        const program_atoms = [];
        const query_atoms = [];
        const new_part = [...part];
        const facts = [];

        res.push(new_part);

        part.forEach(atom => {
            if (atom.predicate === options.program_predicate) {
                program_atoms.push(Base64.decode(atom.terms[0].string));
            } else if (atom.predicate === options.query_predicate) {
                query_atoms.push(Base64.decode(atom.terms[0].string));
            } else {
                facts.push(`${atom.str}.`);
            }
        });

        try {
            const program = await context.expand_mustache_queries(part, program_atoms.join("\n") + "\n" + facts.join('\n'), options.multistage);
            const query = await context.expand_mustache_queries(part, query_atoms.join("\n"), options.multistage);
            const answers = await answer(program, query);
            answers.forEach(answer => {
                new_part.push(parse_atom(`${options.output_predicate}(${answer.join(', ')})`));
            });
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
