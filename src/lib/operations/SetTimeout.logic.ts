import {Option, type OperationContext} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "Set Timeout";
export const default_extra_options = {
    seconds: Option(30, "The maximum time in seconds for a Clingo execution", "number"),
};

export async function apply(input: Model[], options: any, context: OperationContext): Promise<Model[]> {
    context.config.clingo_timeout = options.seconds;
    return input;
}
