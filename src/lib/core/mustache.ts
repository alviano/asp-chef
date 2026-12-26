// The Mustache queries of ASP Chef ({{ ... }} in Markdown, charts, prompts, ...): each query is answered by clingo
// on the atoms of a model. No UI: the environment is injected.
//   mustache.pegjs, mustache_syntax.ts   from a text to its queries, and from a query to a program
//   mustache.ts                          the stages, and the queries of each one
//   mustache_render.ts                   from the answer to a query to the text replacing it
import { error_of, type Model, parse_atoms } from '$lib/core/atoms';
import { ClingoFailure } from '$lib/core/clingo_errors';
import type { Clingo } from '$lib/core/operation';
import { render_answer } from './mustache_render';
import { hide_queries, parse_mustache, program_of, type Query, rules_of, show_queries, string_to_asp } from './mustache_syntax';

type Search = Pick<Clingo, 'search_models'>;
type Notify = (message: string) => void;

/** Texts whose queries always give other queries are stopped. */
export const MAX_STAGES = 100;

/** The nodes of a text; its errors have their position, as the errors of clingo. */
function parse(message: string) {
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

/** The settings ({{+ ... }} and {{* ... }}) for the queries of a text, from `offset` to the next one. */
interface Settings { offset: number, atoms: string[] }

/** A text, and the settings that were in force where each part of it was written. */
interface Stage { text: string, settings: Settings[] }

async function expand_stage(clingo: Search, notify: Notify, part: Model, { text, settings }: Stage, index: number): Promise<Stage> {
    const res: Stage = { text: '', settings: [] };
    let own: string[] = [];                 // the settings in this text
    let cleared: Settings | undefined;      // {{-}} clears the settings of previous stages only for what is written with it

    for (const node of parse(text)) {
        const inherited = settings.findLast(({ offset }) => offset <= node.offset);
        const atoms = [...inherited === undefined || inherited === cleared ? [] : inherited.atoms, ...own];
        res.settings.push({ offset: res.text.length, atoms });

        const expand = async (query: Query) => {
            const model = parse_atoms([...atoms, ...await answer(clingo, part, query)]);
            res.text += render_answer(model, message => notify(`${message} (Mustache query in #${index})`));
        };
        switch (node.type) {
            case 'Text':
                res.text += node.value;
                break;
            case 'MultilineString':
                res.text += string_to_asp(node);
                break;
            case 'FString':     // {{f"..."}} is {{= {{f"..."}} }}
                await expand({ type: 'Expression', terms: [node], body: [] });
                break;
            case 'Reset':
                own = [];
                cleared = inherited;
                break;
            case 'PersistentTerms':
            case 'PersistentProgram':
                own.push(...await answer(clingo, part, node));
                break;
            default:
                await expand(node);
        }
    }
    return res;
}

/**
 * Expand the Mustache queries in `message`, using the atoms of `part` (`index`: the ingredient, for messages). If
 * `multistage`, the queries in the result are expanded too, until nothing changes: they have the settings in force where they
 * were written. The queries in the data (`part`) are not expanded.
 */
export async function expand_mustache_queries(clingo: Search, notify: Notify, part: Model, message: string, index: number,
                                              multistage = false): Promise<string> {
    const data = multistage ? part.map(atom => ({ ...atom, str: hide_queries(atom.str) })) : part;
    let current = await expand_stage(clingo, notify, data, { text: message, settings: [] }, index);
    if (!multistage) return show_queries(current.text);

    let previous = message;
    for (let stage = 1; current.text !== previous; stage++) {
        if (stage === MAX_STAGES) {
            throw new Error(`Stopped after ${MAX_STAGES} stages of "Expand queries again": the queries always give other queries`);
        }
        previous = current.text;
        current = await expand_stage(clingo, notify, data, current, index);
    }
    return show_queries(current.text);
}
