import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atom} from "$lib/core/atoms";
import {Base64} from "js-base64";

export const operation = "@preview/SurveyJS";
export const default_extra_options = {
    predicate: Option("__survey__", "Predicate containing the Survey.js configuration", "predicate_name"),
    output_predicate: Option("__output__", "Predicate to wrap the survey answers in", "predicate_name"),
    // instance_index: 0,
    multistage: Option(false, "Reiterated expansion of Mustache queries in survey configuration", "boolean"),
    echo: Option(false, "Include survey configuration in output", "boolean"),
    show_model_index: Option(false, "Show model index above survey", "boolean"),
    data: Option<(unknown[] | null)[]>([], "Survey answers data: for each model, the answers (null if none)", "json"),
    surveys: Option<(string | null)[][]>([], "Fingerprints of the surveys answered in data: answers to another survey are ignored", "json"),
};

/**
 * A short text that identifies a survey, from its configuration with the queries expanded: answers are stored by
 * position, and after a change of the input another survey may be there. Not for security (53 bits, cyrb53).
 */
export function fingerprint(configuration: string): string {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < configuration.length; i++) {
        const code = configuration.charCodeAt(i);
        h1 = Math.imul(h1 ^ code, 2654435761);
        h2 = Math.imul(h2 ^ code, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

type Answers = Pick<Options<typeof default_extra_options>, 'data' | 'surveys'>;

/**
 * The answers stored for a survey of a model, and the fingerprint of the survey they were given to (null in recipes
 * saved before fingerprints: accepted for any survey). Undefined if there are none; a list is what Clear stored before.
 */
export function stored_answers(options: Answers, model_index: number, survey_index: number) {
    const answers = options.data?.[model_index]?.[survey_index];
    if (!answers || Array.isArray(answers)) {
        return undefined;
    }
    return { answers, survey: options.surveys?.[model_index]?.[survey_index] ?? null };
}

/** Store the answers to a survey (null to clear them). Lists have no holes: they are not the same after a reload. */
export function store_answers(options: Answers, model_index: number, survey_index: number, answers: unknown, survey: string | null) {
    const stored = <T>(lists: T[][] | null, value: T) => {
        const res = Array.from({ length: Math.max(lists?.length ?? 0, model_index + 1) }, (_, i) => [...(lists?.[i] ?? [])]);
        res[model_index] = Array.from({ length: Math.max(res[model_index].length, survey_index + 1) },
            (_, i) => i === survey_index ? value : res[model_index][i] ?? null);
        return res;
    };
    options.data = stored(options.data as unknown[][], answers);
    options.surveys = stored(options.surveys, survey);
}

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {

    await context.show(input);

    const filtered = options.echo ? input : input.map(part => part.filter(atom => atom.predicate !== options.predicate));

    if (!options.output_predicate) {
        return filtered;
    }

    const res: Model[] = [];
    for (const [model_index, part] of filtered.entries()) {
        const output: Model = [];
        const surveys = input[model_index].filter(atom => atom.predicate === options.predicate);
        for (const [survey_index, atom] of surveys.entries()) {
            const stored = stored_answers(options, model_index, survey_index);
            if (stored === undefined) {
                continue;
            }
            try {
                if (stored.survey !== null) {
                    const configuration = await context.expand_mustache_queries(input[model_index],
                        Base64.decode(atom.terms[0].string), options.multistage);
                    if (fingerprint(configuration) !== stored.survey) {
                        continue;
                    }
                }
                output.push(parse_atom(`${options.output_predicate}("${Base64.encode(JSON.stringify(stored.answers))}")`));
            } catch (error) {
                context.error(error);
            }
        }
        res.push(output.length > 0 ? [...part, ...output] : part);
    }
    return res;
}
