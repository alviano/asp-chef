import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atom} from "$lib/core/atoms";
import { Base64 } from 'js-base64';

export const operation = '@DTDL/Generate';
export const default_extra_options = {
    mode: Option("llm", "", "string"), // 'llm', 'template', 'schema'
    predicate: Option("__base64__", "Predicate containing the natural language query (a Base64-encoded string)", "predicate_name"),
		predicate_config: Option("__llms_config__", "Predicate containing the LLMs configuration (a Base64-encoded string)", "predicate_name"),
		echo: Option(false, "Whether to keep the query atoms in the output", "boolean"),
		dtdl: Option("", "DTDL sent to the pipeline: added to every model, Base64-encoded in the predicate", "string")
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);
    if (!options.dtdl) {
        return input;
    }
    const res = [];
    try {
        const atom = parse_atom(`${options.predicate}("${Base64.encode(options.dtdl)}")`);
        input.forEach(part => res.push([...part, atom]));
    } catch (error) {
        context.error(error, res);
    }
    return res;
}
