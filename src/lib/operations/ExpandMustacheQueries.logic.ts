import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {decode_content, type Model, parse_atom} from "$lib/core/atoms";
import {Base64} from "js-base64";

export const operation = "Expand Mustache Queries";
export const default_extra_options = {
    predicate: Option('__base64__', "Predicate containing the Base64-encoded string to expand", "predicate_name"),
    recursively: Option(false, "Reiterated expansion of Mustache queries", "boolean"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const res = [];
    for (const part of input) {
        try {
            const res_part = [];
            for (const atom of part) {
                if (atom.predicate !== options.predicate) {
                    res_part.push(atom);
                } else {
                    const content = decode_content(atom);
                    const expanded = await context.expand_mustache_queries(part, content, options.recursively);
                    res_part.push(parse_atom(`${options.predicate}("${Base64.encode(expanded)}")`));
                }
            }
            res.push(res_part);
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
