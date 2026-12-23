import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "@vis.js/Network";
export const default_extra_options = {
    height: Option(500, "Height of the canvas", "number"),
    predicate: Option("__vis__", "Predicate containing the Network configuration (a Base64-encoded JSON)", "predicate_name"),
    multistage: Option(false, "Reiterated expansion of Mustache queries in configuration", "boolean"),
    echo: Option(false, "Include configuration in output", "boolean"),
    show_model_index: Option(false, "Show model index above graphics", "boolean"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);
    return options.echo ? input : input.map(part => part.filter(atom => atom.predicate !== options.predicate));
}
