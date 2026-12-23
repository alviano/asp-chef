import {type OperationContext} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "Store";
export const default_extra_options = {
};

export async function apply(input: Model[], options: any, context: OperationContext): Promise<Model[]> {
    const id = context.id;

    context.store.set(id, input);
    return input;
}
