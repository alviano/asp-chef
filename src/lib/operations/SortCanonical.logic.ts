import {type OperationContext} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import sortBy from 'lodash/sortBy';

export const operation = "Sort Canonical";
export const default_extra_options = {
};

export async function apply(input: Model[], options: any, context: OperationContext): Promise<Model[]> {
    return input.map(model => sortBy(model, atom => atom.str));
}
