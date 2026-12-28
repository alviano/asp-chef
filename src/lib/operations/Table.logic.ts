import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "Table";
export const default_extra_options = {
    search: Option('', "Initial search query for the table", "string"),
    hide_search: Option(false, "Whether to hide the search bar", "boolean"),
    hide_model_index: Option(false, "Whether to hide the model index mapping", "boolean"),
    hide_sort_buttons: Option(false, "Whether to hide the column sorting buttons", "boolean"),
    height: Option(500, "Maximum height of the tables, in pixels", "number"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);
    return input;
}
