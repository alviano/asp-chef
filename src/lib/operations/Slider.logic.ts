import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atom} from "$lib/core/atoms";

export const operation = "Slider";
export const default_extra_options = {
    output_predicate: Option('__slider__', "Predicate to wrap the slider value in", "predicate_name"),
    value: Option(1, "The current value of the slider", "number"),
    min: Option(1, "The minimum value of the slider. If a predicate name is provided, its first term is used.", "number|predicate_name"),
    max: Option(10, "The maximum value of the slider. If a predicate name is provided, its first term is used.", "number|predicate_name"),
    label: Option("", "The label to display for the slider", "string"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);
    return input.map(part => [...part, parse_atom(`${options.output_predicate}(${options.value})`)]);
}
