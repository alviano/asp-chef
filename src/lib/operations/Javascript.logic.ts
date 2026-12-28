import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import {run_code} from "$lib/core/code_operation";

export const operation = "Javascript";
export const default_extra_options = {
    height: Option(500, "Height of the editor", "number"),
    code: Option('', "Javascript code to execute", "string"),
    options: {},
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    return run_code(input, options, context, 'JavaScript', (models, values) => context.run_javascript(options.code, models, values));
}
