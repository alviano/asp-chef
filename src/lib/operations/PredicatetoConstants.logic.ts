import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atom} from "$lib/core/atoms";
import {Base64} from "js-base64";

export const operation = "Predicate to Constants";
export const default_extra_options = {
    constants_predicate: Option('__const__', "Predicate containing the constant definitions (name, value)", "predicate_name"),
    output_predicate: Option('__base64__', "Predicate to wrap the modified content in", "predicate_name"),
    echo: Option(false, "Include the original constants in the output", "boolean"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const res = [];
    for (const part of input) {
        try {
            const model = [];
            const consts = [];
            part.forEach(atom => {
                if (atom.predicate === options.constants_predicate && atom.terms.length === 2) {
                    consts.push(`#const ${atom.terms[0].str} = ${atom.terms[1].str}.\n`);
                    if (!options.echo) {
                        return;
                    }
                }
                model.push(atom);
            });
            const content = Base64.encode(consts.join(''));
            const encoded_content = parse_atom(`${options.output_predicate}("${content}")`);
            model.push(encoded_content);
            res.push(model);
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
