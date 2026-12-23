import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms} from "$lib/core/atoms";
import {Base64} from "js-base64";

export const operation = "Server";
export const default_extra_options = {
    url: Option('', "The URL of the server to send models to", "string"),
    options: Option('', "Options to send to the server", "string"),
    decode_predicate: Option('__base64__', "Predicate to decode (Base64) from input and send to the server", "predicate_name"),
    echo_encoded_content: Option(false, "Whether to include the original encoded content in the output", "boolean"),
};

async function call_server(context, options, input_part, decoded_input) {
    const response = await context.fetch(options.url, {
        method: "POST",
        mode: "cors",
        cache: context.config.cache_policy,
        credentials: "same-origin",
        headers: new Headers([["Content-Type", "application/json"]]),
        body: JSON.stringify({
            input_part: input_part,
            decoded_input: decoded_input,
            options: options.options,
        }),
    });
    const json = await response.json();
    return json.models;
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
