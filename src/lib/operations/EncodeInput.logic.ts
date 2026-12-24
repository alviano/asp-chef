import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms, error_of} from "$lib/core/atoms";
import {Base64} from "js-base64";
import {consts} from "$lib/consts";

export const operation = "Encode Input";
export const default_extra_options = {
    predicate: Option('__base64__', "Predicate to wrap the encoded input in", "predicate_name"),
    echo_input: Option(false, "Include the original input in the output", "boolean"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const mapper = atom => atom.str + '.';
    const content = Base64.encode(input.map(part => part.map(mapper).join('\n')).join('\n' + consts.SYMBOLS.MODELS_SEPARATOR + '\n'));
    const encoded_content = `${options.predicate}("${content}").`;

    if (!options.echo_input) {
        const model = await context.clingo.search_model(encoded_content);
        return [parse_atoms(model)];
    }

    const res = [];
    for (const part of input) {
        const failure = error_of(part);
        if (failure) {
            res.push(failure);
            continue;
        }
        try {
            const program = part.map(mapper).join('\n') + encoded_content;
            const model = await context.clingo.search_model(program);
            res.push(parse_atoms(model));
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
