import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "Set Timeout";
export const default_extra_options = {
    seconds: Option(30, "The maximum time in seconds for a Clingo execution", "number"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    context.config.clingo_timeout = options.seconds;
    return input;
}

// the limit is set again at every run, also if the ingredient did not change
export const uncachable = true;
