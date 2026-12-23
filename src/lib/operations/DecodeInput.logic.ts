import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, process_input} from "$lib/core/atoms";
import {Base64} from "js-base64";
import {consts} from "$lib/consts";

export const operation = "Decode Input";
export const default_extra_options = {
    predicate: Option('__base64__', "Predicate containing the Base64-encoded input to decode", "predicate_name"),
    echo: Option(false, "Include the original atom in the output", "boolean"),
    include_others: Option(false, "Include other atoms (not matching the predicate) in the output", "boolean"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const mapper = atom => atom.str + '.';

    const expanded = input.map(part => part.map(atom => {
        if (atom.predicate === options.predicate) {
            return Base64.decode(atom.terms[0].string) + (options.echo ? '\n' + mapper(atom) : '');
        } else if (options.include_others) {
            return mapper(atom);
        }
    }).join('\n')).join('\n' + consts.SYMBOLS.MODELS_SEPARATOR + '\n');

    try {
        return await process_input(context.clingo, expanded, false);
    } catch (error) {
        context.error(error);
        return [];
    }
}
