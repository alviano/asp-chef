import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = '@DTDL/Query';
	export const default_extra_options = {
		predicate: Option("__base64__", "Predicate containing the natural language query (a Base64-encoded string)", "predicate_name"),
		predicate_config: Option("__llms_config__", "Predicate containing the LLMs configuration (a Base64-encoded string)", "predicate_name"),
		echo: Option(false, "Whether to keep the query atoms in the output", "boolean")
	};

	

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
		await context.show(input);
		return options.echo
			? input
			: input.map((model) => model.filter((atom) => atom.predicate !== options.predicate));
}
