import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {decode_content, type Model, parse_atom} from "$lib/core/atoms";
import {Base64} from "js-base64";
import {LLMs} from "$lib/operations/@LLMs/llms";

export const operation = "@LLMs/Chat Completion";
export const default_extra_options = {
    config: Option('__llms_config__', "Predicate containing the LLM configuration", "predicate_name"),
    message: Option('__message__', "Predicate containing the messages for the conversation", "predicate_name"),
    system: Option('__system__', "Predicate for system role text", "predicate_name"),
    user: Option('__user__', "Predicate for user role text", "predicate_name"),
    assistant: Option('__assistant__', "Predicate for assistant role text", "predicate_name"),
    echo_message: Option(false, "Include messages in output", "boolean"),
    echo_system: Option(false, "Include system messages in output", "boolean"),
    echo_user: Option(false, "Include user messages in output", "boolean"),
    echo_assistant: Option(false, "Include assistant messages in output", "boolean"),
    output: Option('__base64__', "Predicate to wrap the completion result in (Base64)", "predicate_name"),
};

function validate_server_type(server_type) {
    if (!["Groq", "OpenAI", "Ollama", "OpenRouter"].includes(server_type)) {
        throw new Error(`${operation}: Unknown server type ${server_type}`)
    }
}

async function call_server(context, server_type, server, api_key, endpoint, model, temperature, messages) {
    const props = {};
    if (temperature !== null) {
        LLMs.add_temperature(server_type, temperature, props);
    }

    const response = await context.fetch(`${server}${endpoint.startsWith("/") ? "" : "/"}${endpoint}`, {
        method: "POST",
        mode: "cors",
        cache: context.config.cache_policy,
        credentials: "same-origin",
        headers: new Headers([
            ["Authorization", `Bearer ${api_key}`],
            ["Content-Type", "application/json"],
        ]),
        body: JSON.stringify({
            model,
            messages,
            stream: false,
            ...props,
        }),
    });
    const text = await response.text();
    let json;
    try {
        json = JSON.parse(text);
    } catch {
        throw new Error(`${operation}: the server did not answer with JSON (status ${response.status})`);
    }
    if (json.error) {
        // an object with a message (OpenAI) or a string (Ollama)
        throw new Error(`${operation}: ${json.error.message ?? (typeof json.error === 'string' ? json.error : JSON.stringify(json.error))}`);
    }
    if (json.choices?.[0]?.message === undefined && json.message?.content === undefined) {
        throw new Error(`${operation}: unexpected answer of the server (status ${response.status}): ${text.substring(0, 200)}`);
    }
    return json;
}

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    if (!options.config || !options.config || !options.output || (!options.message && !options.system && !options.user && !options.assistant)) {
        return input;
    }

    const res = [];
    for (const part of input) {
        try {
            const res_part = [];

            let server_type = null;
            let server = null;
            let endpoint = '';
            let model = null;
            let temperature = null;
            const messages = [];

            part.forEach(atom => {
                if (atom.predicate === options.config) {
                    if (!atom.terms || atom.terms.length !== 2 || !atom.terms[0].functor || (atom.terms[0].terms && atom.terms[0].terms.length > 0) || (atom.terms[1].string !== "" && !atom.terms[1].string)) {
                        context.notify(`@LLMs/Chat Completion: Cannot interpret configuration atom ${atom.str}`)
                    } else {
                        if (atom.terms[0].functor === 'server_type') {
                            server_type = LLMs.decode_string(atom.terms[1].string);
                        } else if (atom.terms[0].functor === 'server') {
                            server = LLMs.decode_string(atom.terms[1].string);
                        } else if (atom.terms[0].functor === 'endpoint') {
                            endpoint = LLMs.decode_string(atom.terms[1].string);
                        } else if (atom.terms[0].functor === 'model') {
                            model = LLMs.decode_string(atom.terms[1].string);
                        } else if (atom.terms[0].functor === 'temperature') {
                            temperature = LLMs.decode_string(atom.terms[1].string);
                        } else {
                            context.notify(`@LLMs/Chat Completion: Cannot interpret configuration atom ${atom.str}`)
                        }
                    }
                } else if (atom.predicate === options.message && atom.terms && atom.terms.length === 1 &&
                    ["system", "user", "assistant"].includes(atom.terms[0].functor) && atom.terms[0].terms.length === 1 && atom.terms[0].terms[0].string) {
                    messages.push({
                        role: atom.terms[0].functor,
                        content: atom.terms[0].terms[0].string,
                    });
                    if (!options.echo_message) {
                        return;
                    }
                } else if (atom.terms && atom.terms.length === 1 && atom.terms[0].string &&
                    (atom.predicate === options.system || atom.predicate === options.user || atom.predicate === options.assistant)) {
                    const role = atom.predicate === options.system ? "system" : atom.predicate === options.user ? "user" : "assistant";
                    messages.push({
                        role: role,
                        content: decode_content(atom),
                    });
                    if (!options[`echo_${role}`]) {
                        return;
                    }
                }

                res_part.push(atom);
            });

            if (server_type && server && model && messages) {
                validate_server_type(server_type);

                const api_key = await context.api_key(server);
                if (api_key) {
                    for (let message_index = 0; message_index < messages.length; message_index++) {
                        const message = messages[message_index].content;
                        messages[message_index].content = await context.expand_mustache_queries(part, message);
                    }
                    const response = await call_server(context, server_type, server, api_key, endpoint, model, temperature, messages);
                    const text = response.choices ? response.choices[0].message.content : response.message.content;
                    const content = Base64.encode(text);
                    const encoded_content = parse_atom(`${options.output}("${content}")`);
                    res_part.push(encoded_content);
                }
            }

            res.push(res_part);
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
