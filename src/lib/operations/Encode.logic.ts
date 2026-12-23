import {Option, type OperationContext} from "$lib/core/operation";
import {type Model, parse_atom} from "$lib/core/atoms";
import {Base64} from "js-base64";
import { json } from '@codemirror/lang-json';
import { python } from '@codemirror/lang-python';
import { javascript } from '@codemirror/lang-javascript';

export const operation = "Encode";
export const default_extra_options = {
    height: Option(200, "Height of the editor", "number"),
    predicate: Option('__base64__', "Predicate to wrap the encoded content in", "predicate_name"),
    content: Option('', "Content to encode", "string"),
    language: Option('', "Language of the content (for syntax highlighting)", "string"),
};

export const languages = new Map();
languages.set('', null);
languages.set('JavaScript', javascript());
languages.set('JSON', json());
languages.set('Python', python());

export async function apply(input: Model[], options: any, context: OperationContext): Promise<Model[]> {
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
