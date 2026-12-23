import {Option, type OperationContext, type Options} from "$lib/core/operation";
import type {Model} from "$lib/core/atoms";

export const operation = "Select Predicates";
export const default_extra_options = {
    predicates: Option([], "List of predicates to include in the output", "predicate_name[]"),
    other_predicates: Option([], "List of other predicates seen in the input", "predicate_name[]"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);
    const included_predicates = new Set(options.predicates);
    return input.map(model => model.filter(atom => included_predicates.has(atom.predicate || 'CONSTANTS')));
}
