/*
 * Run a recipe without UI (Node, tests): the same steps as Recipe.process in the browser, without the cache of outputs.
 */
import { type Model, process_input } from '$lib/core/atoms';
import type { Clingo, OperationContext, OperationLogic } from '$lib/core/operation';
import type { Ingredient } from '$lib/core/recipe_format';
import { consts } from '$lib/consts';
import { Base64 } from 'js-base64';

/** The logic of the operations, by name. */
export type Operations = Map<string, OperationLogic>;

/** The logic of the operation of an ingredient (also deprecated operations, as in the browser). */
export function operation_logic(operations: Operations, operation: string): OperationLogic {
    const logic = operations.get(operation) ?? operations.get(`@deprecated/${operation}`);
    if (logic === undefined) {
        throw Error('Unknown operation: ' + operation);
    }
    return logic;
}

export interface RunOptions {
    operations: Operations;
    clingo: Clingo;
    /** The context of the ingredient at `index`. */
    context: (index: number, ingredient: Ingredient) => OperationContext;
}

/** Apply the ingredients of `recipe` to `input`, until the end or the first ingredient with `stop`. */
export async function run_recipe(recipe: Ingredient[], input: string, encode_input: boolean,
                                 {operations, clingo, context}: RunOptions): Promise<Model[]> {
    let result = await process_input(clingo, input, encode_input);
    for (const [index, ingredient] of recipe.entries()) {
        if (ingredient.options.apply) {
            const logic = operation_logic(operations, ingredient.operation);
            try {
                result = await logic.apply(result, ingredient.options, context(index, ingredient));
            } catch (error) {
                throw new Error(`#${index + 1}. ${ingredient.operation}: ${error instanceof Error ? error.message : error}`,
                    {cause: error});
            }
        }
        if (ingredient.options.stop) {
            break;
        }
    }
    return result;
}

/** Models as text: facts, models separated by the models separator (as in the output panel). */
export function format_models(models: Model[], empty_model = 'EMPTY MODEL'): string {
    return models
        .map((atoms) => atoms.length === 0 ? empty_model : atoms.map((atom) => atom.str + '.').join('\n'))
        .join('\n' + consts.SYMBOLS.MODELS_SEPARATOR + '\n');
}

/** Models as text, decoding the content of `__base64__` atoms (the "decode output" of a recipe, as in /headless). */
export function format_decoded_models(models: Model[]): string {
    return models.map(model =>
        model.map(atom => atom.predicate !== '__base64__' ? `${atom.str}.` : Base64.decode(atom.terms[0].string)).join('\n'))
        .join(consts.SYMBOLS.MODELS_SEPARATOR);
}
