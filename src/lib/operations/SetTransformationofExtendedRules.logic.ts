import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const values = {
    "all" : "Transform all extended rules to basic rules",
    "choice" : "Transform choice rules, but keep cardinality and weight rules",
    "card" : "Transform cardinality rules, but keep choice and weight rules",
    "weight" : "Transform cardinality and weight rules, but keep choice rules",
    "scc" : "Transform \"recursive\" cardinality and weight rules",
    "integ" : "Transform cardinality integrity constraints",
    "dynamic" : "Transform \"simple\" extended rules, but keep more complex ones",
    "no": "Disable"
};

export const operation = "Set Transformation of Extended Rules";
export const default_extra_options = {
    value: Option('all', "How to transform extended rules in Clingo (all, choice, card, weight, scc, integ, dynamic, no)", Object.keys(values).join('|')),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    context.config.change_clingo_option('--trans-ext=', options.value);
    return input;
}

export const uncachable = true;
