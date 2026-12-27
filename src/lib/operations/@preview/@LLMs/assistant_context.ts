// What the assistants know of ASP Chef and of the recipe, in the browser (what is told to the model: local_assistant_prompt.ts).
import {get} from "svelte/store";
import {error_of, type Model} from "$lib/core/atoms";
import {first_sentence} from "$lib/palette";
import {graph_problem} from "$lib/operations/Graph.logic";
import {Recipe} from "$lib/recipe";
import {ui} from "$lib/state.svelte";
import {recipe} from "$lib/stores";
import {AIAssistantUtils} from "./ai_assistant";
import {SeenRecipe, check_request, read_suggestions, split_suggestions} from "./suggested_ingredients";
import {relevant_operations, shorten_texts} from "./local_assistant_prompt";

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
    return (await AIAssistantUtils.fetchDocumentation(operations, true)).filter(({documentation}) => documentation);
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
    if (documentation.length === 0 && !suggestions.problem && suggestions.ingredients.every(({problem, doubt}) => !problem && !doubt)) {
        return undefined;
    }
    return check_request(suggestions, documentation.map(({name, documentation}) => `Documentation for "${name}":\n\n${documentation}`));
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

/** What went wrong in the last run, from the ingredient at `first`. */
export function errors_of(ingredients: readonly {operation: string, options: any}[], first = 0): string[] {
    return ingredients.flatMap((ingredient, index) => index < first ? [] : ui.errors_at_index[index]
        ? [`Ingredient #${index + 1} (${ingredient.operation}): ${ui.errors_at_index[index]}`]
        : graph_errors(ingredient, index));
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
        // the first 3 are sent
        models: reached ? arrived?.map((model, i) => i < 3 ? model.map(atom => atom.str) : []) ?? null : undefined,
        errors: errors_of(ingredients),
    };
}
