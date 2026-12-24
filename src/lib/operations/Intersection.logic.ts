import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms, error_of} from "$lib/core/atoms";
import {Base64} from "js-base64";

export const operation = "Intersection";
export const default_extra_options = {
    height: Option(200, "Height of the rules editor", "number"),
    rules: Option('', "Rules to use for computing the intersection", "string"),
    decode_predicate: Option('__base64__', "Predicate to decode (Base64) before adding it to the program", "predicate_name"),
    echo_encoded_content: Option(false, "Include the original encoded atom in the program", "boolean"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const mapper = atom => atom.str + '.';
    const res = [];
    for (const part of input) {
        const failure = error_of(part);
        if (failure) {
            res.push(failure);
            continue;
        }
        try {
            const program = part.map(atom => {
                if (atom.predicate === options.decode_predicate) {
                    return Base64.decode(atom.terms[0].string) + (options.echo_encoded_content ? '\n' + mapper(atom) : '');
                }
                return mapper(atom);
            }).join('\n') + options.rules;
            const consequences = await context.clingo.cautious_consequences(program);
            res.push(parse_atoms(consequences));
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
