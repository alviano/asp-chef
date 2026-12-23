import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "@deprecated/Apex Charts";
export const default_extra_options = {
    predicate: Option("__chart__", "Predicate containing the chart configuration (Base64 JSON)", "predicate_name"),
    multistage: Option(false, "Reiterated expansion of Mustache queries in chart configuration", "boolean"),
    echo: Option(false, "Include chart configuration in output", "boolean"),
    show_model_index: Option(false, "Show model index above chart", "boolean"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);
    return options.echo ? input : input.map(part => part.filter(atom => atom.predicate !== options.predicate));
}
