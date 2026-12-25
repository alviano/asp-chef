import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {decode_content, type Model, parse_atom} from "$lib/core/atoms";
import {Base64} from "js-base64";
import {DTDL} from "$lib/operations/@DTDL/dtdl.js";

export const operation = "@DTDL/Parse";
export const default_extra_options = {
    predicate: Option("__base64__", "Predicate containing the DTDL content (a Base64-encoded string)", "predicate_name"),
    prefix: Option('', "Prefix to add to all output lines (e.g., for better formatting in the console)", "string"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const res = [];
    for (const part of input) {
        try {
            const input_part = [];
            for (const atom of part) {
                if (atom.predicate === options.predicate) {
                    const content = decode_content(atom);
                    const program = await DTDL.parser(content, options.prefix);
                    const encoded_term = Base64.encode(program);
                    input_part.push(parse_atom(`${options.predicate}("${encoded_term}")`));
                } else {
                    input_part.push(atom);
                }
            }
            res.push(input_part);
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
