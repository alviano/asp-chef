import {Option, type OperationContext, type Options} from "$lib/core/operation";
import type {Model} from "$lib/core/atoms";

export const operation = "Markdown";
export const default_extra_options = {
    predicate: Option("__base64__", "Predicate containing the Markdown content (a Base64-encoded string)", "predicate_name"),
    multistage: Option(false, "Reiterated expansion of Mustache queries in content", "boolean"),
    echo: Option(false, "Include content in output", "boolean"),
    show_model_index: Option(false, "Show model index above content", "boolean"),
};

// the content is rendered by the UI (+Markdown.svelte), which receives the input models
export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);
    return options.echo ? input : input.map(model => model.filter(atom => atom.predicate !== options.predicate));
}
