import {type OperationContext} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "Reverse Models";
export const default_extra_options = {
};

export async function apply(input: Model[], options: any, context: OperationContext): Promise<Model[]> {
    return [...input].reverse();
}
