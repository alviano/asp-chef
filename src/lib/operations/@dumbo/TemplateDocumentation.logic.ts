import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atom} from "$lib/core/atoms";
import {Base64} from "js-base64";
import {Dumbo} from "$lib/operations/@dumbo/dumbo";

export const operation = "@dumbo/Template Documentation";
export const default_extra_options = {
    height: Option(500, "Height of the result container", "number"),
    filter: Option("", "Regex filter for template names", "string"),
    show_rules: Option(false, "Whether to show template rules in the documentation", "boolean"),
    output_predicate: Option("", "Predicate to wrap the generated documentation in", "predicate_name"),
    custom_template_input_predicate: Option("", "Custom predicate for template input (overrides default)", "predicate_name"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input, options);

    if (!options.output_predicate) {
        return input;
    }

    const templates = await Dumbo.fetch_core_templates(context);
    const new_atoms = [];
    for (const template of templates.filter(template => template.match(new RegExp(options.filter, 'i')))) {
        const doc = Dumbo.core_template_documentation(template);
        const rules = Dumbo.core_template_program(template);
        const content = Base64.encode(
            `## ${template}\n\n${doc}` + (options.show_rules ? `\n\n#### Template Rules\n\n\`\`\`\n${rules}\n\`\`\`` : '')
        );
        const encoded_content = `${options.output_predicate}("${content}")`;
        new_atoms.push(parse_atom(encoded_content));
    }
    return input.map(part => [...part, ...new_atoms]);
}
