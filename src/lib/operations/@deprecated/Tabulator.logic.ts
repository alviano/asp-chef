import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "@deprecated/Tabulator";
export const default_extra_options = {
    predicate: Option("__tab__", "Predicate containing the table configuration (Base64 JSON)", "predicate_name"),
    echo: Option(false, "Include table configuration in output", "boolean"),
    show_model_index: Option(false, "Show model index above table", "boolean"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);
    return options.echo ? input : input.map(part => part.filter(atom => atom.predicate !== options.predicate));
}
