import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = '@DTDL/Analysis';
export const default_extra_options = {
    predicate: Option("__base64__", "Predicate containing ASP code to add to the program (a Base64-encoded string)", "predicate_name"),
    prefix: Option('', "Prefix to add to all output lines (e.g., for better formatting in the console)", "string"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);
    // the content is always removed (the operation has no option `echo`, which was always undefined)
    return input.map((model) => model.filter((atom) => atom.predicate !== options.predicate));
}
