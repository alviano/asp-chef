import {Option, type OperationContext} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import { Base64 } from 'js-base64';
import { LLMs } from '$lib/operations/@LLMs/llms';

export const operation = '@DTDL/Debug';
export const default_extra_options = {
    predicate: Option("__base64__", "Predicate containing the Markdown content (a Base64-encoded string)", "predicate_name"),
    prefix: Option('', "Prefix to add to all output lines (e.g., for better formatting in the console)", "string"),
};

export async function apply(input: Model[], options: any, context: OperationContext): Promise<Model[]> {
    await context.show(input);
    return options.echo
        ? input
        : input.map((model) => model.filter((atom) => atom.predicate !== options.predicate));
}
