import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atom} from "$lib/core/atoms";
import { LLMs } from '$lib/operations/@LLMs/llms';

export const operation = '@LLMs/Config';
export const default_extra_options = {
    server_type: Option(LLMs.SERVER_TYPES()[0], "The LLM server type", Object.keys(LLMs.SERVER_TYPES()).join('|')),
    server: Option(LLMs.DEFAULT_SERVER(), "The LLM server URL", "string"),
    endpoint: Option('/chat/completions', "The LLM server endpoint", "string"),
    model: Option('openai/gpt-oss-120b', "The LLM model to use", "string"),
    temperature: Option(20, "The temperature for the LLM (0-100)", "number"),
    predicate: Option('__llms_config__', "The predicate to use for the configuration facts", "predicate_name")
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, _context: OperationContext): Promise<Model[]> {
    const facts = [];
    if (options.server) {
        facts.push(
            parse_atom(`${options.predicate}(server, "${LLMs.encode_string(options.server)}")`)
        );
        facts.push(
            parse_atom(
                `${options.predicate}(server_type, "${LLMs.encode_string(options.server_type)}")`
            )
        );
    }
    if (options.endpoint) {
        facts.push(
            parse_atom(
                `${options.predicate}(endpoint, "${LLMs.encode_string(options.endpoint)}")`
            )
        );
    }
    if (options.model) {
        facts.push(
            parse_atom(`${options.predicate}(model, "${LLMs.encode_string(options.model)}")`)
        );
    }
    if (options.temperature || options.temperature === 0) {
        facts.push(
            parse_atom(
                `${options.predicate}(temperature, "${LLMs.encode_string(options.temperature)}")`
            )
        );
    }
    return input.map((part) => [...part, ...facts]);
}
