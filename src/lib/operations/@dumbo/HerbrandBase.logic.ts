import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import {Dumbo} from "$lib/operations/@dumbo/dumbo";
import {Base64} from "js-base64";

export const operation = "@dumbo/Herbrand Base";
export const default_extra_options = {
    program_predicate: Option('__program__', "Predicate containing the Dumbo program (Base64 JSON)", "predicate_name"),
    echo_program: Option(false, "Whether to include the original program in the output", "boolean"),
    herbrand_base_predicate: Option('__herbrand_base__', "Predicate to wrap the generated Herbrand Base in", "predicate_name"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const res = [];
    for (const part of input) {
        try {
            const input_part = [];
            const program = [];
            part.forEach(atom => {
                if (atom.predicate === options.program_predicate) {
                    program.push(Base64.decode(atom.terms[0].string));
                    if (!options.echo_program) {
                        return;
                    }
                }
                input_part.push(atom);
            });
            const json = await Dumbo.fetch(context, "herbrand-base/", {
                program: program.join('\n'),
            });
            input_part.push(Dumbo.encode_program(json.herbrand_base, options.herbrand_base_predicate));
            res.push(input_part);
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
