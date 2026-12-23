import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "Set Configuration";
export const default_extra_options = {
    value: Option('auto', "The Clingo configuration to use (e.g., auto, trendy, crafty)", "auto|frumpy|jumpy|tweety|handy|crafty|trendy|many"),
};

export const values = {
    "auto" : "Select configuration based on problem type",
    "frumpy" : "Use conservative defaults",
    "jumpy" : "Use aggressive defaults",
    "tweety" : "Use defaults geared towards asp problems",
    "handy" : "Use defaults geared towards large problems",
    "crafty" : "Use defaults geared towards crafted problems",
    "trendy" : "Use defaults geared towards industrial problems",
    "many" : "Use default portfolio to configure solver(s)",
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    context.config.change_clingo_option('--configuration=', options.value);
    return input;
}

export const uncachable = true;
