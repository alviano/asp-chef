// What the assistants know of ASP Chef and of the recipe, in the browser (what is told to the model: local_assistant_prompt.ts).
import {input_lines} from "./input_text";
import {get} from "svelte/store";
import {error_of, type Model} from "$lib/core/atoms";
import {ClingoFailure, explained, warnings_of} from "$lib/core/clingo_errors";
import {with_lua_library} from "$lib/core/helpers";
import type {ServerAccess} from "$lib/core/operation";
import {Dumbo} from "$lib/operations/@dumbo/dumbo";
import {first_sentence} from "$lib/palette";
import {graph_problem} from "$lib/operations/Graph.logic";
import {Recipe} from "$lib/recipe";
import {settings, ui} from "$lib/state.svelte";
import {recipe} from "$lib/stores";
import {Utils} from "$lib/utils";
import {AIAssistantUtils} from "./ai_assistant";
import {SeenRecipe, check_request, read_suggestions, split_suggestions, templates_problem, type Suggestions} from "./suggested_ingredients";
import {known_operation, predicates_of, relevant_operations, shorten, shorten_texts, similar_operations, type ToolCall} from "./local_assistant_prompt";
import {outcome_text, refusal, rules_text, template_text, templates_text} from "./trial";

/** The operations, each with a sentence. */
export async function describe_operations(): Promise<Record<string, string>> {
    return Object.fromEntries(await Promise.all(Recipe.operations('').map(async name =>
        [name, await Recipe.operation_doc(name, true, true).then(first_sentence, () => '')])));
}

/**
 * Documentation that can help with a question, at most of `max` operations: a small model rarely asks for it. Those that
 * the question seems to be about (nothing for the answers of ASP Chef), and those of the ingredients above the one at `index`.
 */
export async function find_help(question: string, descriptions: Record<string, string>, index: number, max: number): Promise<string[]> {
    const above = get(recipe).slice(0, index).map(({operation}) => operation).reverse();
    const operations = [...(question.startsWith('SYSTEM:') ? [] : relevant_operations(question, descriptions)), ...above];
    return (await documentation_of([...new Set(operations)].slice(0, max))).map(({name, documentation}) => `${name}\n${documentation}`);
}

async function documentation_of(operations: string[]) {
    return (await AIAssistantUtils.fetchDocumentation(operations)).filter(({documentation}) => documentation);
}

/** The changes suggested in a block. */
export async function suggestions_in(code: string, seen: SeenRecipe) {
    return await read_suggestions(code, {
        operations: Recipe.operations(''),
        defaults: operation => Recipe.operation_default_options(operation),
        ingredients: seen.given,
        text_limit: seen.text_limit,
        common: COMMON_OPTIONS(),
    });
}

/** Left to the user. */
export const COMMON_OPTIONS = () => [...Object.keys(Recipe.common_default_options()), 'height'];

/** The question to the model on its suggestions, if some are wrong or with operations that it has not read about. */
export async function check_of(answer: string, seen: SeenRecipe, documented: Set<string>): Promise<string | undefined> {
    const block = split_suggestions(answer).findLast(({type}) => type === 'recipe');
    if (block === undefined) {
        return undefined;
    }
    const suggestions = await suggestions_in(block.content, seen);
    const unknown = new Set(suggestions.ingredients.filter(({kind, operation}) => kind !== 'remove' && !documented.has(operation)).map(({operation}) => operation));
    const documentation = await documentation_of([...unknown].slice(0, 6));
    const errors = await errors_in_rules(suggestions);
    if (errors.length === 0 && documentation.length === 0 && !suggestions.problem && suggestions.ingredients.every(({problem, doubt}) => !problem && !doubt)) {
        return undefined;
    }
    return check_request(suggestions, [...errors, ...documentation.map(({name, documentation}) => `Documentation for "${name}":\n\n${documentation}`)]);
}

/** The ingredients in YAML, each with its number in the recipe. */
export function numbered(yaml: string, first: number): string {
    return yaml.replace(/^- operation:/gm, item => `# ingredient ${first++}\n${item}`);
}

/** The page shows no graph and says why, but the recipe goes on. */
function graph_errors({operation, options}: {operation: string, options: any}, index: number): string[] {
    const [model] = index > 0 ? Recipe.models_after(index - 1) : [];
    const problem = operation === 'Graph' && options.apply && model && !error_of(model) ? graph_problem(model, options.predicate) : undefined;
    return problem ? [`Ingredient #${index + 1} (Graph) shows nothing: the model that it receives ${problem}`] : [];
}

/** The recipe goes on, without the rules of the templates. */
function template_errors(ingredient: {operation: string, options: any}, index: number, ingredients: readonly {operation: string, options: any}[]): string[] {
    const after = ingredients.slice(index + 1).filter(({options}) => options.apply).map(({operation}) => operation);
    const problem = ingredient.options.apply ? templates_problem(ingredient, after) : undefined;
    return problem ? [`Ingredient #${index + 1}: ${problem}.`] : [];
}

/** What went wrong in the last run, from the ingredient at `first`. */
export function errors_of(ingredients: readonly {operation: string, options: any}[], first = 0): string[] {
    return ingredients.flatMap((ingredient, index) => index < first ? [] : ui.errors_at_index[index]
        ? [`Ingredient #${index + 1} (${ingredient.operation}): ${ui.errors_at_index[index]}`]
        : [...graph_errors(ingredient, index), ...template_errors(ingredient, index, ingredients)]);
}

/** The recipe as seen by the assistant at `index`; `arrived`: the models that its logic received, if known. */
export function recipe_context(index: number, context_ingredients: number, arrived: Model[] | undefined) {
    const ingredients = get(recipe);
    const how_many = context_ingredients === 0 ? index : Math.min(context_ingredients, index);
    const reached = !(ui.stopped_at < index) && !ingredients.slice(0, index).some(({options}) => options.apply && options.stop);
    return {
        how_many,
        seen: new SeenRecipe(ingredients, index - how_many + 1, index),
        recipe: async (max_text: number) => how_many === 0 ? '' :
            numbered(await Recipe.ingredients_to_yaml(index - how_many, how_many, value => shorten_texts(value, max_text)), index - how_many + 1),
        input: ui.recipe_input,
        // what arrives to the first ingredient that is sent, and what each one gives; those that did not run are left out
        predicates: Array.from({length: how_many + 1}, (_, i) => index - how_many - 1 + i)
            .map(i => [i === -1 ? 'Input' : `After #${i + 1}`, i === index - 1 && arrived ? arrived : Recipe.models_after(i)] as const)
            .filter(([, models]) => models.length > 0 && !models.some(model => error_of(model)))
            .map(([step, models]): [string, string[]] => [step, predicates_of(models)]),
        // the first 3 are sent
        models: reached ? arrived?.map((model, i) => i < 3 ? model.map(atom => atom.str) : []) ?? null : undefined,
        errors: errors_of(ingredients),
    };
}

/** At once. */
const MAX_DOCUMENTS = 8;

/** The requests in a few words, for the user. */
export function requests_text(calls: ToolCall[]): string {
    const text = (call: ToolCall) => call.type === 'doc' ? `the documentation of ${call.operations.join(', ')}`
        : call.type === 'input' ? `the lines ${call.start}-${call.end} of the input`
        : call.type === 'templates' ? `the templates for "${call.search}"`
        : call.type === 'template' ? `the template ${call.names.join(', ')}`
        : call.type === 'run' ? 'the result of a program'
        : call.type === 'expand' ? 'the templates of a program expanded'
        : 'the operations';
    return `Asked for ${calls.map(text).join(', and ')}`;
}

const server = (): ServerAccess => ({fetch: (url, init) => fetch(url, init), config: {server_url: settings.server_url}});

async function expand(program: string): Promise<string> {
    return (await Dumbo.fetch(server(), 'template/expand-program/', {program})).program;
}

const APPLIES_TEMPLATES = /__apply_template__|__template__/;
const SECONDS = 5;

/** A program that nobody has read: alone, for a few seconds. */
async function run(program: string): Promise<string> {
    const refused = refusal(program);
    if (refused) {
        return refused;
    }
    const expanded = APPLIES_TEMPLATES.test(program) ? await expand(program) : program;
    const complete = with_lua_library(expanded);
    // lines are those of the program, without the library
    const clear = (failure: ClingoFailure) => complete === expanded ? failure : explained(failure, () => [{name: '', text: expanded}]);
    const result = await Utils.clingo_run(complete, 3, [], SECONDS) as any;
    if (result.Result === 'ERROR') {
        throw clear(new ClingoFailure(result.Error, complete));
    }
    return `${expanded === program ? '' : `The expanded program:\n${rules_text(shorten(expanded, 6000))}\n`}${
        outcome_text(result, warnings_of(result.Warnings ?? [], complete).map(warning => clear(warning).message))}`;
}

const NO_SERVER = 'no server';
/** Then the model is told to answer. */
const MAX_TRIES = 4;

/** `asked`: the requests of this question, that are not answered twice. */
async function answer_trial(call: Exclude<ToolCall, {type: 'doc'} | {type: 'input'} | {type: 'operations_list'}>, asked: Set<string>): Promise<string> {
    const needs_server = call.type !== 'run' || APPLIES_TEMPLATES.test(call.program);
    if (needs_server && asked.has(NO_SERVER)) {
        return 'The templates are still not available: do not request them again, and do not use `__apply_template__`. Answer now, and tell the user so.';
    }
    const key = JSON.stringify(call);
    if (asked.has(key)) {
        return 'The answer to this request is above, and it does not change: do not repeat it, go on with the answer for the user.';
    }
    asked.add(key);
    try {
        if (call.type === 'run') {
            const tries = [...asked].filter(key => key.startsWith('{"type":"run"')).length;
            return `Result of the program:\n${await run(call.program)}${tries >= MAX_TRIES ? '\nYou have tried enough programs: answer the user now.' : ''}`;
        }
        if (call.type === 'expand') {
            return refusal(call.program) ?? `The expanded program:\n${rules_text(shorten(await expand(call.program), 12000))}`;
        }
        const templates = await Dumbo.core_templates(server());
        return 'names' in call ? call.names.slice(0, 5).map(name => template_text(name, templates)).join('\n\n')
            : 'search' in call ? templates_text(call.search, templates) : '';
    } catch (error) {
        const message = error instanceof Error ? error.message : `${error}`;
        const unreachable = /^Cannot reach the server/.test(message);
        if (unreachable) {
            asked.add(NO_SERVER);
        }
        return unreachable
            ? `The templates are not available: ${settings.server_url} does not reply. Tell the user to start the server of asp-chef-cli, or, if it is running, to check that the browser and the server allow this page (${location.origin}) to reach it, and to ask again. Do not present rules of yours as a template.`
            : /TIMEOUT/.test(message) ? `The program did not end in ${SECONDS} seconds: try it with a smaller example.` : `It failed: ${shorten(message, 2000)}`;
    }
}

/** Errors in the rules that do not depend on the data: wrong syntax, unsafe variables. */
async function errors_in_rules({ingredients}: Suggestions): Promise<string[]> {
    const found = await Promise.all(ingredients.map(async ({operation, options, problem}) => {
        const rules = options.rules;
        if (problem || typeof rules !== 'string' || !['Search Models', 'Optimize', 'Union', 'Intersection'].includes(operation) || refusal(rules)) {
            return [];
        }
        const result = await Utils.clingo_run(rules, 1, [], 3).catch(() => undefined) as any;      // too slow, or stopped: no matter
        return result?.Result === 'ERROR' && /syntax error|unsafe/i.test(result.Error)
            ? [`The rules of ${operation} are wrong: ${shorten(new ClingoFailure(result.Error, rules).message, 1000)}`] : [];
    }));
    return found.flat();
}

/** The answer of ASP Chef to all the requests of a model that knows the list of the operations, and the documentation of some; `asked_before`: in this question. */
export async function answer_requests(calls: ToolCall[], known: Set<string>, asked_before: Set<string>, can_read_input: (start: number, end: number) => Promise<boolean>): Promise<string> {
    const parts: string[] = [];
    for (const call of calls) {
        if (call.type === 'operations_list') {
            parts.push('The list of the operations is in your instructions.');
        } else if (call.type === 'input') {
            const key = `${call.start}-${call.end}`;
            if (asked_before.has(key)) {
                parts.push(`The answer about the lines ${key} of the input is above: do not repeat it.`);
                continue;
            }
            asked_before.add(key);
            const text = input_lines(ui.recipe_input, call.start, call.end);
            // nothing of it is in the other answers: no need to ask the user
            parts.push(!text.startsWith('Input lines') || await can_read_input(call.start, call.end) ? text : 'The user does not send the input: answer without it.');
        } else if (call.type !== 'doc') {
            parts.push(await answer_trial(call, asked_before));
        } else {
            const names = [...new Set(call.operations.map(name => known_operation(name, Recipe.operations(''))))];
            const above = names.filter(name => known.has(name));
            const asked = names.filter(name => !known.has(name));
            if (above.length > 0) {
                parts.push(`You have already the documentation of ${above.join(', ')}: do not ask for it again.`);
            }
            for (const {name, documentation} of await AIAssistantUtils.fetchDocumentation(asked.slice(0, MAX_DOCUMENTS))) {
                const similar = documentation ? [] : similar_operations(name, Recipe.operations(''));
                parts.push(documentation ? `Documentation for "${name}":\n\n${documentation}`
                    : `There is no operation "${name}".${/^@dumbo\//.test(name) ? ' If it is a template, request it with {"system_call":{"type":"template","names":[...]}}.' : ''}${similar.length > 0 ? ` Similar ones: ${similar.join(', ')}.` : ''}`);
            }
            if (asked.length > MAX_DOCUMENTS) {
                parts.push(`Not given, they are too many: ${asked.slice(MAX_DOCUMENTS).join(', ')}.`);
            }
        }
    }
    return `SYSTEM: ${parts.join('\n\n')}`;
}
