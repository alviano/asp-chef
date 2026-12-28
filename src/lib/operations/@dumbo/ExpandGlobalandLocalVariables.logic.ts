import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {decode_content, type Model} from "$lib/core/atoms";
import {Dumbo} from "$lib/operations/@dumbo/dumbo";

export const operation = "@dumbo/Expand Global and Local Variables";
export const default_extra_options = {
    program_predicate: Option('__program__', "Predicate containing the Dumbo program (Base64 JSON)", "predicate_name"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const res = [];
    for (const part of input) {
        try {
            const input_part = [];
            const program = [];
            part.forEach(atom => {
                if (atom.predicate === options.program_predicate) {
                    program.push(decode_content(atom));
                    return;
                }
                input_part.push(atom);
            });
            const json = await Dumbo.fetch(context, "expand-global-and-local-variables/", {
                program: program.join('\n'),
            });
            input_part.push(Dumbo.encode_program(json.program, options.program_predicate));
            res.push(input_part);
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
