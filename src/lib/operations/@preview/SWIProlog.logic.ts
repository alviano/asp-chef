import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {decode_content, error_of, type Model, parse_atom} from "$lib/core/atoms";
import {ClingoFailure} from "$lib/core/clingo_errors";
import {TaskStopped} from "$lib/core/task_runner";
import {PrologError, term_of_atom} from "./prolog";

export const operation = "@preview/SWI Prolog";
export const default_extra_options = {
    program_predicate: Option("__program__", "Predicate containing the SWI Prolog program (a Base64-encoded string, possibly with Mustache queries)", "predicate_name"),
    query_predicate: Option("__query__", "Predicate containing the SWI Prolog query (a Base64-encoded string, possibly with Mustache queries)", "predicate_name"),
    output_predicate: Option("__answer__", "Predicate to store the answers to the given query", "predicate_name"),
    multistage: Option(false, "Reiterated expansion of Mustache queries in content", "boolean"),
    number: Option(0, "Number of answers to search for (0 for all)", "number"),
};

/** An error of Prolog, with where it is in the program or in the query. */
function prolog_failure({problem: {message, source, line, column = 0}}: PrologError, texts: Record<'program' | 'query', string>) {
    return source === undefined || line === undefined ? new Error(message) :
        new ClingoFailure(`<string>:${line}:${column + 1}-${column + 2}: error: ${message}`, texts[source], source === 'program' ? 'the Prolog program' : 'the Prolog query');
}

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const res = [];
    for (const part of input) {
        const failure = error_of(part);
        if (failure) {
            res.push(failure);
            continue;
        }
        const texts = {program: '', query: ''};
        try {
            const content_of = (predicate: string) => part.filter(atom => atom.predicate === predicate).map(decode_content).join('\n');
            texts.program = await context.expand_mustache_queries(part, content_of(options.program_predicate), options.multistage);
            texts.query = await context.expand_mustache_queries(part, content_of(options.query_predicate), options.multistage);
            if (texts.query.trim() === '') {
                throw new Error(`There is no query in the model: write it in an Encode ingredient with predicate ${options.query_predicate}`);
            }
            const facts = part.filter(({predicate}) => predicate !== options.program_predicate && predicate !== options.query_predicate).map(term_of_atom);
            const queries = part.filter(({predicate}) => predicate === options.query_predicate).length;
            const answers = await context.run_prolog({...texts, facts, number: options.number || 0}).catch(error => {
                // e.g., two of these ingredients: the atoms for the first one are still there for the second
                throw queries > 1 && error instanceof PrologError && error.problem.source === 'query' ?
                    new Error(`There are ${queries} atoms ${options.query_predicate} in the model: use other predicates for each SWI Prolog ingredient, also for the programs`) : error;
            });
            res.push([...part, ...answers.map(terms => parse_atom(terms.length === 0 ? options.output_predicate : `${options.output_predicate}(${terms.join(',')})`))]);
        } catch (error) {
            if (error instanceof TaskStopped) {
                break;      // the recipe was changed, and it runs again: not for the other models
            }
            context.error(error instanceof PrologError ? prolog_failure(error, texts) : error, res);
        }
    }
    return res;
}
