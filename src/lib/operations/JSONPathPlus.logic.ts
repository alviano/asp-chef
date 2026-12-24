import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms, error_of} from "$lib/core/atoms";
import {Base64} from "js-base64";
import {JSONPath} from "jsonpath-plus";

export const operation = "JSON Path Plus";
export const default_extra_options = {
    decode_predicate: Option('__base64__', "Predicate to decode from Base64 before applying JSONPath Plus", "predicate_name"),
    echo_encoded_content: Option(false, "Include the original encoded atom in the output", "boolean"),
    query: Option('', "JSONPath Plus query to apply", "string"),
    output_predicate: Option('__json__', "Predicate to wrap the query results in", "predicate_name")
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const object_mapper = object => {
        if (typeof object === 'string') {
            return `"${object.replaceAll('"', '\\"')}"`;
        } else if (typeof object === 'number') {
            return Number.isInteger(object) ? object : `"${object}"`;
        } else if (Array.isArray(object)) {
            return object.map(object_mapper).join(',')
        } else if (typeof object === 'object') {
            return Object.keys(object).map(key => `${key}(${object_mapper(object[key])})`).join(',');
        }
        return object
    };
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
                    const data = JSON.parse(Base64.decode(atom.terms[0].string));
                    const answer = JSONPath({path: options.query, json: data}) as unknown[];
                    return answer.map(object_mapper).map(term => `${options.output_predicate}(${term}).`).join('\n') +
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
