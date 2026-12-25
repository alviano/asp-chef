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
            const answers = await context.run_prolog(program, query);
            answers.forEach(answer => {
                new_part.push(parse_atom(`${options.output_predicate}(${answer.join(', ')})`));
            });
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
