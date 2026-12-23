import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "Output";
export const default_extra_options = {
    height: Option(200, "Height of the output container", "number"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);
    return input;
}
