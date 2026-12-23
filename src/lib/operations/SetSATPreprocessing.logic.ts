import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const values = {
    "1" : "Variable elimination with subsumption (VE)",
    "2" : "VE with limited blocked clause elimination (BCE)",
    "3" : "Full BCE followed by VE",
    "no": "Disable"
};

export const operation = "Set SAT Preprocessing";
export const default_extra_options = {
    value: Option('2', "The level of SAT preprocessing to apply in Clingo", Object.keys(values).join('|')),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    context.config.change_clingo_option('--sat-prepro=', options.value);
    return input;
}

export const uncachable = true;
