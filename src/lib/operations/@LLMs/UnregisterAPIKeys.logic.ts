import {type OperationContext} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import {LLMs} from "$lib/operations/@LLMs/llms";

export const operation = "@LLMs/Unregister API Keys";
export const default_extra_options = {
};

export async function apply(input: Model[], options: any, context: OperationContext): Promise<Model[]> {
    await context.show(input);
    return input;
}
