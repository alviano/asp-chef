import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atom} from "$lib/core/atoms";

export const operation = "@preview/Image Capture";
export const default_extra_options = {
    crop_left: Option(null, "Number of pixels to crop from the left", "integer"),
    crop_right: Option(null, "Number of pixels to crop from the right", "integer"),
    crop_top: Option(null, "Number of pixels to crop from the top", "integer"),
    crop_bottom: Option(null, "Number of pixels to crop from the bottom", "integer"),
    output_predicate: Option('__png__', "Predicate to store the image", "predicate_name"),
    auto_output: Option(0, "Delay (ms) to automatically store the image when the recipe is executed (0 to disable)", "integer"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    let output_png = null;
    try {
        output_png = await context.show(input, options);
    } catch { /* component not mounted, possibly because of headless mode */ }
    if (options.output_predicate && output_png) {
        return input.map(model => [...model, parse_atom(`${options.output_predicate}("${output_png}")`)]);
    }
    return input;
}
