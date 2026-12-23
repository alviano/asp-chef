import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import orderBy from 'lodash/orderBy';

export const operation = "Sort by Predicate or Argument";
export const default_extra_options = {
    sort_index: Option(0, "The index of the argument to sort by (0 for predicate)", "number"),
    descending: Option(false, "Whether to sort in descending order", "boolean"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, _context: OperationContext): Promise<Model[]> {
    const comparator = options.sort_index === 0 ?
        [atom => atom.predicate] :
        [atom => {
            if (!atom.terms) {
                return undefined;
            }
            const term = atom.terms[options.sort_index - 1];
            if (term === undefined) {
                return undefined
            } else if (term.number !== undefined) {
                return term.number;
            } else {
                return term.str;
            }
        }];
    // stable also when descending (atoms with the same key keep their order): sorts can be stacked
    return input.map(model => orderBy(model, comparator, [options.descending ? 'desc' : 'asc']));
}
