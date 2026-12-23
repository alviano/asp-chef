import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atom} from "$lib/core/atoms";
import {Base64} from "js-base64";

export const operation = "@preview/SurveyJS";
export const default_extra_options = {
    predicate: Option("__survey__", "Predicate containing the Survey.js configuration", "predicate_name"),
    output_predicate: Option("__output__", "Predicate to wrap the survey answers in", "predicate_name"),
    // instance_index: 0,
    multistage: Option(false, "Reiterated expansion of Mustache queries in survey configuration", "boolean"),
    echo: Option(false, "Include survey configuration in output", "boolean"),
    show_model_index: Option(false, "Show model index above survey", "boolean"),
    data: Option<(unknown[] | null)[]>([], "Survey answers data: for each model, the answers (null if none)", "json"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {

    await context.show(input);

    const filtered = options.echo ? input : input.map(part => part.filter(atom => atom.predicate !== options.predicate));

    if (!options.output_predicate) {
        return filtered;
    }

    return filtered.map((part, index) => {
        if (index < options.data.length && options.data[index] !== null) {
            const data_length = input[index].filter(atom => atom.predicate === options.predicate).length;
            const output_atoms = options.data[index].filter((data, data_index) => !!data && data_index < data_length).map(data => parse_atom(`${options.output_predicate}("${Base64.encode(JSON.stringify(data))}")`));
            return [...part, ...output_atoms];
        }
        return part;
    });
}
