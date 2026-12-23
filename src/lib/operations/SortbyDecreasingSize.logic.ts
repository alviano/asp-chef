import {type OperationContext} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import _ from 'lodash';

export const operation = "Sort by Decreasing Size";
export const default_extra_options = {
};

export async function apply(input: Model[], options: any, context: OperationContext): Promise<Model[]> {
    return _.sortBy(input, [model => -model.length]);
}
