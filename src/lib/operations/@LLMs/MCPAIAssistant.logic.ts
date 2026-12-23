import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = '@LLMs/MCP AI Assistant';

export const default_extra_options = {
    server_url: Option('http://localhost:8100', 'MCP Server base URL', 'string'),
    auto_reconnect: Option(true, 'Auto-reconnect on disconnect', 'boolean'),
    context_ingredients: Option(
        0,
        'Number of previous operations to include as context (0 for all)',
        'number'
    )
};

export async function apply(input: Model[], _options: Options<typeof default_extra_options>, _context: OperationContext): Promise<Model[]> {
    return input;
}
