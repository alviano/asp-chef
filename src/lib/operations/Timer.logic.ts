import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atom} from "$lib/core/atoms";

export const operation = "Timer";
export const default_extra_options = {
    seconds: Option(5, "The interval in seconds for the timer", "number"),
    output_predicate: Option("__timer__", "Predicate to wrap the timer value in", "predicate_name"),
    active: Option(true, "Whether the timer is currently active", "boolean"),
};
export const uncachable = true;

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    options.seconds = Math.max(options.seconds, 1);
    context.rerun_every?.(options.active ? options.seconds : null);
    if (!options.output_predicate) {
        return input;
    }
    const date = new Date();
    const time = parse_atom(`${options.output_predicate}(${date.getHours()}, ${date.getMinutes()}, ${date.getSeconds()})`);
    return input.map(part => [...part, time]);
}
