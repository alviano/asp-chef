import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms} from "$lib/core/atoms";
import {ask_server} from "$lib/core/ask_server";
import {Base64} from "js-base64";

export const operation = "Server";
export const default_extra_options = {
    url: Option('', "The URL of the server to send models to", "string"),
    options: Option('', "Options to send to the server", "string"),
    decode_predicate: Option('__base64__', "Predicate to decode (Base64) from input and send to the server", "predicate_name"),
    echo_encoded_content: Option(false, "Whether to include the original encoded content in the output", "boolean"),
};

async function call_server(context: OperationContext, options: Options<typeof default_extra_options>, input_part: string[], decoded_input: string[]): Promise<string[][]> {
    const { models } = await ask_server(context, options.url, { input_part, decoded_input, options: options.options },
        { cache: context.config.cache_policy }) ?? {};
    if (!Array.isArray(models)) {
        throw new Error('The reply of the server has no models (it must be an object with a property "models", a list of lists of atoms)');
    }
    return models;
}

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const res = [];
    for (const part of input) {
        const input_part = [];
        const decoded_input = [];
        try {
            part.forEach(atom => {
                if (atom.predicate === options.decode_predicate) {
                    decoded_input.push(Base64.decode(atom.terms[0].string))
                    if (!options.echo_encoded_content) {
                        return;
                    }
                }
                input_part.push(atom.str);
            });
            const models = await call_server(context, options, input_part, decoded_input);
            models.forEach(model => {
                res.push(parse_atoms(model));
            });
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
