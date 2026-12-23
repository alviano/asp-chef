import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const algorithms = {
    "bb,lin" : "Model-guided optimization with Basic lexicographical descent",
    "bb,hier" : "Model-guided optimization with Hierarchical (highest priority criteria first) descent",
    "bb,inc" : "Model-guided optimization with Hierarchical descent with exponentially increasing steps",
    "bb,dec" : "Model-guided optimization with Hierarchical descent with exponentially decreasing steps",
    "usc,oll" : "Core-guided optimization with Relaxation algorithm Use strategy from unclasp",
    "usc,one" : "Core-guided optimization with Relaxation algorithm Add one cardinality constraint per core",
    "usc,k" : "Core-guided optimization with Relaxation algorithm Add cardinality constraints of bounded size",
    "usc,pmres" : "Core-guided optimization with Relaxation algorithm Add clauses of size 3",
};

export const usc_options = {
    "disjoint" : "Disjoint-core preprocessing",
    "succinct" : "No redundant (symmetry) constraints",
    "stratify" : "Stratification heuristic for handling weights",
};

export const shrink_algorithms = {
    "lin" : "Forward linear search unsat",
    "inv" : "Inverse linear search not unsat",
    "bin" : "Binary search",
    "rgs" : "Repeated geometric sequence until unsat",
    "exp" : "Exponential search until unsat",
    "min" : "Linear search for subset minimal core",
};

export const operation = "Set Optimization Strategy";
export const default_extra_options = {
    algorithm: Option('usc,k', "The optimization algorithm to use", Object.keys(algorithms).join('|')),
    disjoint: Option(true, "Enable disjoint-core preprocessing", "boolean"),
    succinct: Option(false, "Avoid redundant (symmetry) constraints", "boolean"),
    stratify: Option(true, "Use stratification heuristic for handling weights", "boolean"),
    k_parameter: Option(0, "The k parameter for the usc,k algorithm", "number"),
    shrink_algorithm: Option('rgs', "The algorithm to use for core shrinking", Object.keys(shrink_algorithms).join('|')),
    shrink_limit: Option(0, "The maximum number of conflicts for core shrinking", "number"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    let value = options.algorithm;
    if (value === 'usc,k') {
        value += ',' + options.k_parameter;
    }
    if (value.startsWith('usc,')) {
        value += ',' + ((options.disjoint ? 1 : 0) | (options.succinct ? 2 : 0) | (options.stratify ? 4 : 0));
        context.config.change_clingo_option('--opt-usc-shrink=', options.shrink_algorithm + ',' + options.shrink_limit);
    }
    context.config.change_clingo_option('--opt-strategy=', value);
    return input;
}

export const uncachable = true;
