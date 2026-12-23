import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import {LLMs} from "$lib/operations/@LLMs/llms";

export const operation = "@LLMs/Register API Key";
export const default_extra_options = {
    server: Option(LLMs.DEFAULT_SERVER(), "The LLM server URL to register the key for", "string"),
};

export async function apply(input: Model[], _options: Options<typeof default_extra_options>, _context: OperationContext): Promise<Model[]> {
    return input;
}
