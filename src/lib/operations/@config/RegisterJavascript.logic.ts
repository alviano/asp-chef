import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "@config/Register Javascript";
export const default_extra_options = {
    local: Option('__local__', "Predicate containing the local Javascript code (Base64)", "predicate_name"),
    url: Option('__url__', "Predicate or URL(s) of the Javascript operation to register", "string"),
    prefix: Option('user', "Prefix for the remote operation name", "string"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);

    return input;
}
