import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Atom, type Model, parse_atoms, error_of} from "$lib/core/atoms";
import {Base64} from "js-base64";

export const operation = "Search Models";
export const default_extra_options = {
    height: Option(200, "Height of the rules editor", "number"),
    rules: Option('', "ASP rules to search for models", "string"),
    number: Option(1, "Number of models to search for", "number"),
    raises: Option(true, "Whether to report errors regarding the expected number of models", "boolean"),
    input_as_constraints: Option(false, "Treat input atoms as integrity constraints", "boolean"),
    decode_predicate: Option('__base64__', "Predicate to decode from Base64 before adding to the program", "predicate_name"),
    echo_encoded_content: Option(false, "Include the original encoded atom in the program", "boolean"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const mapper = options.input_as_constraints ?
        (atom: Atom) => `:- not ${atom.str}.` :
        (atom: Atom) => atom.str + '.';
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
                    return Base64.decode(atom.terms[0].string) + (options.echo_encoded_content ? '\n' + atom.str + '.' : '');
                }
                return mapper(atom);
            }).join('\n') + '\n' + options.rules;
            const models = await context.clingo.search_models(program, options.number, options.raises);
            models.forEach(model => {
                res.push(parse_atoms(model));
            });
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
