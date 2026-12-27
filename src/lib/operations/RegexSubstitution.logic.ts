import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {decode_content, type Model, parse_atom} from "$lib/core/atoms";
import {Base64} from "js-base64";

export const operation = "Regex Substitution";
export const default_extra_options = {
    decode_predicate: Option('__base64__', "Predicate to decode from Base64 before applying substitution", "predicate_name"),
    pattern: Option('', "Regex pattern to search for", "string"),
    pattern_flags: Option('', "Regex flags (e.g., 'g', 'i', 'm')", "string"),
    replacement: Option('', "Replacement string", "string"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    if (!options.decode_predicate || !options.pattern) {
        return input;
    }

    let pattern, replacement;
    try {
        pattern = new RegExp(options.pattern.replaceAll("\\t", "\t").replaceAll("\\n", "\n").replaceAll("\\r", "\r"), options.pattern_flags);
        replacement = options.replacement.replaceAll("\\t", "\t").replaceAll("\\n", "\n").replaceAll("\\r", "\r");
    } catch (error) {
        context.error(error, []);
        return [];
    }

    const res = [];
    for (const part of input) {
        try {
            res.push(part.map(atom => {
                if (atom.predicate !== options.decode_predicate) {
                    return atom;
                }
                const content = decode_content(atom);
                const encoded_content = Base64.encode(content.replace(pattern, replacement));
                return parse_atom(`${options.decode_predicate}("${encoded_content}")`);
            }));
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
