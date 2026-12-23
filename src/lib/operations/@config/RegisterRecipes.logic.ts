import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "@config/Register Recipes";
export const default_extra_options = {
    predicate: Option('__base64__', "Predicate containing the recipes list (Base64)", "predicate_name"),
    prefix: Option('user', "Prefix for the remote operations names", "string"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);

    return input;
}
