import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atom} from "$lib/core/atoms";
import { DTDL } from '$lib/operations/@DTDL/dtdl';

export const operation = '@DTDL/Config';
export const default_extra_options = {
    endpoint: Option('', 'Azure Digital Twins endpoint URL (e.g. https://myadt.digitaltwins.azure.net)', 'string'),
    api_version: Option('2023-10-31', 'Azure DT API version', 'string'),
    model_filter: Option('', 'Filter instances by DTDL model ID (optional)', 'string'),
    predicate: Option('__dtdl_azure_config__', 'Predicate used for configuration facts', 'predicate_name'),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, _context: OperationContext): Promise<Model[]> {
    const facts = [];
    if (options.endpoint) {
        facts.push(parse_atom(`${options.predicate}(endpoint, "${DTDL.escapeString(options.endpoint)}")`));
    }
    if (options.api_version) {
        facts.push(parse_atom(`${options.predicate}(api_version, "${DTDL.escapeString(options.api_version)}")`));
    }
    if (options.model_filter) {
        facts.push(parse_atom(`${options.predicate}(model_filter, "${DTDL.escapeString(options.model_filter)}")`));
    }
    return input.map((part) => [...part, ...facts]);
}
