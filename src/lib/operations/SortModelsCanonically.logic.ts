import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import sortBy from 'lodash/sortBy';

export const operation = "Sort Models Canonically";
export const default_extra_options = {
    ignored_predicates: Option([], "List of predicates to ignore when checking for consecutive uniqueness", "predicate_name[]"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);

    return sortBy(input, model => {
        return model.filter(atom => !options.ignored_predicates.includes(atom.predicate))
            .map(atom => atom.str).toString();
    });
}
