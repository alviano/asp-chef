import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "Select Model";
export const default_extra_options = {
    model_index: Option(1, "The index of the model to select (1-based)", "number"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {

    await context.show(input);
    if (options.model_index >= 1 && options.model_index <= input.length) {
        return [input[options.model_index - 1]];
    }
    throw new Error('invalid index ' + options.model_index);
}
