/*
 * The engine of recipes: the browser (Recipe.process), /headless, nested recipes and Node run recipes with it.
 * What differs between them (the cache of outputs, the progress shown in the UI, aborting) comes as hooks.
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

/** Apply the operation of the ingredient at `index` to `input`. */
export type ApplyIngredient = (index: number, ingredient: Ingredient, input: Model[]) => Promise<Model[]>;

/** Apply ingredients with the logic of their operations, in the context given for each ingredient. */
export function logic_apply(operations: Operations,
                            context: (index: number, ingredient: Ingredient) => OperationContext): ApplyIngredient {
    return (index, ingredient, input) =>
        operation_logic(operations, ingredient.operation).apply(input, ingredient.options, context(index, ingredient));
}

/** Optional hooks of a run (all of them are used by the browser). */
export interface RunHooks {
    /** Checked before each ingredient: true stops the run (e.g., a new run was requested). */
    aborted?: () => boolean;
    /** The ingredient at `index` is next (e.g., to show the progress). */
    starting?: (index: number, ingredient: Ingredient) => void;
    /** The output of the ingredient computed in a previous run, if it can be reused. */
    cached_output?: (index: number, ingredient: Ingredient) => Model[] | undefined;
    /** The ingredient is going to be computed (applied or not): e.g., clear its errors and the next cached outputs. */
    computing?: (index: number, ingredient: Ingredient) => void;
    /** The output of an applied ingredient (e.g., to cache it). */
    computed?: (index: number, ingredient: Ingredient, output: Model[]) => void;
}

export interface RunOptions {
    clingo: Clingo;
    apply: ApplyIngredient;
    hooks?: RunHooks;
}

/** An error that stops a recipe: `where` is `Input` or the ingredient (`#2. Search Models`); `cause` is the error. */
export class RecipeError extends Error {
    constructor(readonly where: string, cause: unknown) {
        super(`${where}: ${cause instanceof Error ? cause.message : cause}`, {cause});
        this.name = 'RecipeError';
    }
}

/** Apply `ingredients` to `input` (models), until the end or the first ingredient with `stop`. */
export async function run_ingredients(ingredients: Ingredient[], input: Model[],
                                      {apply, hooks = {}}: Omit<RunOptions, 'clingo'>,
                                      index_of = (index: number) => index): Promise<Model[]> {
    let result = input;
    for (const [position, ingredient] of ingredients.entries()) {
        if (hooks.aborted?.()) {
            break;
        }
        const index = index_of(position);
        hooks.starting?.(index, ingredient);
        const cached = hooks.cached_output?.(index, ingredient);
        if (cached !== undefined) {
            result = ingredient.options.apply ? cached : result;
        } else {
            hooks.computing?.(index, ingredient);
            if (ingredient.options.apply) {
                try {
                    result = await apply(index, ingredient, result);
                } catch (error) {
                    throw new RecipeError(`#${index + 1}. ${ingredient.operation}`, error);
                }
                hooks.computed?.(index, ingredient, result);
            }
        }
        if (ingredient.options.stop) {
            break;
        }
    }
    return result;
}

/** Apply the ingredients of `recipe` to `input` (text), until the end or the first ingredient with `stop`. */
export async function run_recipe(recipe: Ingredient[], input: string, encode_input: boolean,
                                 options: RunOptions): Promise<Model[]> {
    let models: Model[];
    try {
        models = await process_input(options.clingo, input, encode_input);
    } catch (error) {
        throw new RecipeError('Input', error);
    }
    return run_ingredients(recipe, models, options);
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
