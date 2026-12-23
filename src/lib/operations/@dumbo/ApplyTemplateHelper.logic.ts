import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atom} from "$lib/core/atoms";
import {Base64} from "js-base64";

export const operation = "@dumbo/Apply Template Helper";
export const default_extra_options = {
    template_name: Option('', "The name of the template to apply", "string"),
    predicate_mapping: Option([], "List of predicate mappings for the template (list of pairs of predicate names)", "[predicate_name, predicate_name][]"),
    output_predicate: Option('__program__', "Predicate to wrap the generated program in (Base64)", "predicate_name"),
    custom_template_input_predicate: Option("", "Predicate providing custom templates", "predicate_name"),
};

export function pack_apply_template(template, predicate_mapping) {
    const mapping = predicate_mapping.filter(value => value[1]).map(value => {
        const [predicate, arity] = value[0].split('/');
        return `,\n    (${predicate}(${arity}), ${value[1]})`;
    })
    if (mapping.length > 0) {
        return `__apply_template__("${template}"${mapping.join("")}\n).`;
    }
    else {
        return `__apply_template__("${template}").`;
    }
}

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input, options);

    if (!options.template_name || !options.output_predicate) {
        return input;
    }

    return input.map(part => [...part, parse_atom(`${options.output_predicate}("${Base64.encode(pack_apply_template(options.template_name, options.predicate_mapping))}")`)])
}
