import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atom} from "$lib/core/atoms";

export const operation = "Keybinding";
export const default_extra_options = {
    key: Option('K', "Key to listen for", "string"),
    case_sensitive: Option(false, "Whether the key should be treated as case-sensitive", "boolean"),
    output_predicate: Option("__key__", "Predicate to use for the output atom when the key is pressed", "predicate_name"),
};

export const last_event = new Map();

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const index = context.index;
    const id = context.id;

    if (options.output_predicate && last_event.has(id)) {
        const the_event = last_event.get(id);
        const atom = `${options.output_predicate}("${the_event[0]}",index(${index + 1}),${the_event[1]})`;
        return input.map(part => [...part, parse_atom(atom)]);
    } else {
        return input;
    }
}
