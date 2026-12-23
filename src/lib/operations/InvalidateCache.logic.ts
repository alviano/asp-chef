import {type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "Invalidate Cache";
export const default_extra_options = {
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    context.invalidate_cached_output();
    return input;
}

export const uncachable = true;
