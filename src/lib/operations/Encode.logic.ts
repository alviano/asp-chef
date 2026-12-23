import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atom} from "$lib/core/atoms";
import {Base64} from "js-base64";

export const operation = "Encode";
export const default_extra_options = {
    height: Option(200, "Height of the editor", "number"),
    predicate: Option('__base64__', "Predicate to wrap the encoded content in", "predicate_name"),
    content: Option('', "Content to encode", "string"),
    language: Option('', "Language of the content (for syntax highlighting)", "string"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const content = Base64.encode(options.content);
    const res = [];
    try {
        const encoded_content = parse_atom(`${options.predicate}("${content}")`);
        input.forEach(part => res.push([...part, encoded_content]));
    } catch (error) {
        context.error(error, res);
    }
    return res;
}
