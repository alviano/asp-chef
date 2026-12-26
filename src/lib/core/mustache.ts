// The Mustache queries of ASP Chef ({{ ... }} in Markdown, charts, prompts, ...): each query is answered by clingo
// on the atoms of a model. No UI: the environment is injected.
//   mustache.pegjs, mustache_syntax.ts   from a text to its queries, and from a query to a program
//   mustache.ts                          the stages, and the queries of each one
//   mustache_render.ts                   from the answer to a query to the text replacing it
import { error_of, type Model, parse_atoms } from '$lib/core/atoms';
import { ClingoFailure } from '$lib/core/clingo_errors';
import type { Clingo } from '$lib/core/operation';
import { render_answer } from './mustache_render';
import { type Node, parse_mustache, program_of, type Query, rules_of, string_to_asp } from './mustache_syntax';

type Search = Pick<Clingo, 'search_models'>;
type Notify = (message: string) => void;

/** Texts whose queries always give other queries are stopped. */
export const MAX_STAGES = 100;

/** The nodes of a text; its errors have their position, as the errors of clingo. */
function parse(message: string): Node[] {
    try {
        return parse_mustache(message);
    } catch (error) {
        const { offset, line } = error.location.start;
        // characters, as for clingo: some of them (emoji) are two in the strings of JavaScript
        const column = [...message.slice(message.lastIndexOf('\n', offset - 1) + 1, offset)].length + 1;
        throw new ClingoFailure(`<string>:${line}:${column}-${column + 2}: error: ${error.message}`, message);
    }
}

/** The atoms and terms shown by a query. */
async function answer(clingo: Search, part: Model, query: Query): Promise<string[]> {
    const failure = error_of(part);
    if (failure) {      // not a program: clingo would only report a syntax error, hiding what went wrong
        throw new Error(`An ingredient above failed: ${failure[0].str}`);
    }
    const models = await clingo.search_models(program_of(part, query), 1, false, true);
    if (models.length !== 1) {
        throw new Error(`Expecting 1 models, found ${models.length}, for the query {{ ${rules_of(query)} }}`);
    }
    return models[0];
}

async function expand_stage(clingo: Search, notify: Notify, part: Model, message: string, index: number): Promise<string> {
    const res: string[] = [];
    let persistent: string[] = [];      // {{+ ... }} and {{* ... }}, until the end of the stage or {{-}}
    const expand = async (query: Query) => {
        const atoms = parse_atoms([...persistent, ...await answer(clingo, part, query)]);
        res.push(render_answer(atoms, message => notify(`${message} (Mustache query in #${index})`)));
    };

    for (const node of parse(message)) {
        switch (node.type) {
            case 'Text':
                res.push(node.value);
                break;
            case 'MultilineString':
                res.push(string_to_asp(node));
                break;
            case 'FString':     // {{f"..."}} is {{= {{f"..."}} }}
                await expand({ type: 'Expression', terms: [node], body: [] });
                break;
            case 'Reset':
                persistent = [];
                break;
            case 'PersistentTerms':
            case 'PersistentProgram':
                persistent.push(...await answer(clingo, part, node));
                break;
            default:
                await expand(node);
        }
    }
    return res.join('');
}

/**
 * Expand the Mustache queries in `message`, using the atoms of `part` (`index`: the ingredient, for messages). If
 * `multistage`, the queries in the result are expanded too, until nothing changes.
 */
export async function expand_mustache_queries(clingo: Search, notify: Notify, part: Model, message: string, index: number,
                                              multistage = false): Promise<string> {
    let current = await expand_stage(clingo, notify, part, message, index);
    if (!multistage) return current;

    let previous = message;
    for (let stage = 1; current !== previous; stage++) {
        if (stage === MAX_STAGES) {
            throw new Error(`Stopped after ${MAX_STAGES} stages of "Expand queries again": the queries always give other queries`);
        }
        previous = current;
        current = await expand_stage(clingo, notify, part, current, index);
    }
    return current;
}
