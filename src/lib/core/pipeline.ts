/*
 * The engine of recipes: the browser (Recipe.process), /headless, nested recipes and Node run recipes with it.
 * What differs between them (the cache of outputs, the progress shown in the UI, aborting) comes as hooks.
 */
import { error_of, type Model, process_input } from '$lib/core/atoms';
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
    /** How the ingredient failed in a previous run, if that can be reused: the recipe stops there again. */
    cached_failure?: (index: number) => RecipeError | undefined;
    /** The operation threw an error, instead of reporting it with `context.error`. */
    threw?: (index: number, ingredient: Ingredient, error: unknown) => void;
    /** The recipe stops at this ingredient, because of an error. */
    failed?: (error: RecipeError) => void;
    /** The output of an applied ingredient (e.g., to cache it). */
    computed?: (index: number, ingredient: Ingredient, output: Model[]) => void;
}

export interface RunOptions {
    clingo: Clingo;
    apply: ApplyIngredient;
    /** The errors reported with `context.error` for the ingredient at `index`, since the last call. */
    take_errors?: (index: number) => unknown[];
    hooks?: RunHooks;
}

/** An error that stops a recipe: `where` is `Input` or the ingredient (`#2. Search Models`); `cause` is the error. */
export class RecipeError extends Error {
    /** `index` is that of the ingredient; undefined for the input. */
    constructor(readonly where: string, cause: unknown, readonly index?: number) {
        super(`${where}: ${cause instanceof Error ? cause.message : cause}`, {cause});
        this.name = 'RecipeError';
    }
}

/** What is shown as output when a recipe does not get to its end. */
export function stopped_output(error: RecipeError, cause: unknown = error.cause): Model[] {
    return [[{ str: `Stopped at ${error.where === 'Input' ? 'the input' : error.where}` }, { str: String(cause) }] as Model];
}

/** Which errors of the ingredient at `position` do not stop the recipe. */
function ignored_errors(ingredients: Ingredient[], position: number): (error: unknown) => boolean {
    if (ingredients[position].options.on_error === 'continue') {
        return () => true;
    }
    // recipes made when errors were in the output, and an ingredient below removed them
    const filters: RegExp[] = [];
    for (let next = position; next < ingredients.length; next++) {
        const { operation, options } = ingredients[next];
        if (next > position && options.apply && /^(@deprecated\/)?Remove Errors$/.test(operation)) {
            try {
                filters.push(new RegExp(String(options.filter ?? ''), 'i'));
            } catch { /* it fails when it is applied */ }
        }
        if (options.stop) {
            break;
        }
    }
    return (error) => filters.some(filter => filter.test(String(error)));
}

/**
 * Apply `ingredients` to `input` (models), until the end or the first ingredient with `stop`.
 * An error stops them (`RecipeError`), unless it is ignored: then the output is without the models that failed.
 */
export async function run_ingredients(ingredients: Ingredient[], input: Model[],
                                      {apply, take_errors = () => [], hooks = {}}: Omit<RunOptions, 'clingo'>,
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
        } else if (ingredient.options.apply && hooks.cached_failure?.(index)) {
            throw hooks.cached_failure(index);
        } else {
            hooks.computing?.(index, ingredient);
            if (ingredient.options.apply) {
                const errors: unknown[] = [];
                take_errors(index);     // e.g., of what was shown by a previous run
                try {
                    result = await apply(index, ingredient, result);
                } catch (error) {
                    errors.push(error);
                    result = [];
                    hooks.threw?.(index, ingredient, error);
                }
                errors.unshift(...take_errors(index));
                if (errors.length > 0 && !hooks.aborted?.()) {
                    const ignored = ignored_errors(ingredients, position);
                    const important = errors.filter(error => !ignored(error));
                    if (important.length > 0) {
                        const failure = new RecipeError(`#${index + 1}. ${ingredient.operation}`, important[important.length - 1], index);
                        hooks.failed?.(failure);
                        throw failure;
                    }
                    // the errors in the output (not everything like them: the atoms of a Javascript can have only a text)
                    const texts = new Set(errors.map(String));
                    result = result.filter(model => !texts.has(String(error_of(model)?.[0].str)));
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
