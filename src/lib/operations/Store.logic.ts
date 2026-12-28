import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "Store";
export const default_extra_options = {
    name: Option('', "A name for the stored models, shown by Restore (optional)", "string"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const id = context.id;

    context.store.set(id, input);
    return input;
}
