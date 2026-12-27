import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {decode_content, type Model, parse_atom} from "$lib/core/atoms";
import {Base64} from "js-base64";

export const operation = "Pack Program";
export const default_extra_options = {
    decode_predicate: Option('__base64__', "Predicate to wrap the packed program in (Base64)", "predicate_name"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const res = [];
    for (const part of input) {
        try {
            const input_part = [];
            part.forEach(atom => {
                if (atom.predicate === options.decode_predicate) {
                    input_part.push(decode_content(atom))
                } else {
                    input_part.push(atom.str + '.');
                }
            });
            const encoded_term = Base64.encode(input_part.join('\n'));
            res.push([parse_atom(`${options.decode_predicate}("${encoded_term}")`)]);
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
