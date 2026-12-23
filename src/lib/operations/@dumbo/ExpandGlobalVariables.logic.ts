import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import {Dumbo} from "$lib/operations/@dumbo/dumbo";
import {Base64} from "js-base64";

export const operation = "@dumbo/Expand Global Variables";
export const default_extra_options = {
    program_predicate: Option('__program__', "Predicate containing the Dumbo program (Base64 JSON)", "predicate_name"),
    herbrand_base_predicate: Option('', "Predicate containing the Herbrand Base (optional)", "predicate_name"),
    expand: {},
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const res = [];
    try {
        Dumbo.validate_one_model(input);
        const input_part = [];
        const program_parts = [];
        const herbrand_base_parts = [];
        input[0].forEach(atom => {
            if (atom.predicate === options.program_predicate) {
                program_parts.push(Base64.decode(atom.terms[0].string));
                return;
            }
            if (atom.predicate === options.herbrand_base_predicate) {
                herbrand_base_parts.push(Base64.decode(atom.terms[0].string));
            }
            input_part.push(atom);
        });
        const program = program_parts.join('\n');
        const herbrand_base = herbrand_base_parts.join('\n');

        await context.show(program);

        const expand = {};
        for (const [rule, variables] of Object.entries(options.expand)) {
            expand[rule] = Object.entries(variables)
                .filter(([, expand]) => expand)
                .map(([variable]) => variable);
        }
        const json = await Dumbo.fetch(context, "expand-global-safe-variables/", {
            program,
            herbrand_base,
            expand,
        });
        input_part.push(Dumbo.encode_program(json.program, options.program_predicate));
        res.push(input_part);
    } catch (error) {
        context.error(error, res);
    }
    return res;
}
