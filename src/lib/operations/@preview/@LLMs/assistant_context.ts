// What the assistants know of ASP Chef and of the recipe, in the browser (what is told to the model: local_assistant_prompt.ts).
import {get} from "svelte/store";
import type {Model} from "$lib/core/atoms";
import {first_sentence} from "$lib/palette";
import {Recipe} from "$lib/recipe";
import {ui} from "$lib/state.svelte";
import {recipe} from "$lib/stores";
import {AIAssistantUtils} from "./ai_assistant";
import {SeenRecipe} from "./suggested_ingredients";
import {relevant_operations, shorten_texts} from "./local_assistant_prompt";

/** The operations, each with a sentence. */
export async function describe_operations(): Promise<Record<string, string>> {
    return Object.fromEntries(await Promise.all(Recipe.operations('').map(async name =>
        [name, await Recipe.operation_doc(name, true, true).then(first_sentence, () => '')])));
}

/** Documentation that can help with a question: a small model rarely asks for it. Nothing for the answers of ASP Chef. */
export async function find_help(question: string, descriptions: Record<string, string>): Promise<string[]> {
    if (question.startsWith('SYSTEM:')) {
        return [];
    }
    const found = await AIAssistantUtils.fetchDocumentation(relevant_operations(question, descriptions), true);
    return found.flatMap(({name, documentation}) => documentation ? [`${name}\n${documentation}`] : []);
}

/** The ingredients in YAML, each with its number in the recipe. */
export function numbered(yaml: string, first: number): string {
    return yaml.replace(/^- operation:/gm, item => `# ingredient ${first++}\n${item}`);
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
        errors: ingredients.flatMap(({operation}, i) => ui.errors_at_index[i] ? [`Ingredient #${i + 1} (${operation}): ${ui.errors_at_index[i]}`] : []),
    };
}
