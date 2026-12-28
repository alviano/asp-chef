import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {decode_content, type Model, parse_atoms, error_of} from "$lib/core/atoms";
import {parse_json} from "$lib/core/json_errors";
import {json_path_facts} from "$lib/core/json_terms";

export const operation = "JSON Path Plus";
export const default_extra_options = {
    decode_predicate: Option('__base64__', "Predicate to decode from Base64 before applying JSONPath Plus", "predicate_name"),
    echo_encoded_content: Option(false, "Include the original encoded atom in the output", "boolean"),
    query: Option('', "JSONPath Plus query to apply", "string"),
    output_predicate: Option('__json__', "Predicate to wrap the query results in", "predicate_name")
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
                    const data = parse_json(decode_content(atom));
                    return json_path_facts(options.query, data, options.output_predicate) +
                        (options.echo_encoded_content ? '\n' + mapper(atom) : '');
                }
                return mapper(atom);
            }).join('\n');
            // facts only: one model (the operation has no options `number` and `raises`, which were always undefined)
            const models = await context.clingo.search_models(program, 1, false);
            models.forEach(model => {
                res.push(parse_atoms(model));
            });
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
