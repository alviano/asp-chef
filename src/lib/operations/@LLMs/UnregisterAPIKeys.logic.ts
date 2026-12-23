import {type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "@LLMs/Unregister API Keys";
export const default_extra_options = {
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);
    return input;
}
