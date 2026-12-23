import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import {Dumbo} from "$lib/operations/@dumbo/dumbo";
import {Base64} from "js-base64";

export const operation = "@dumbo/SDL";
export const default_extra_options = {
    program_predicate: Option('__program__', "Predicate containing the SDL program (Base64 JSON)", "predicate_name"),
    minizinc: Option(false, "Target MiniZinc compilation (rather than ASP)", "boolean"),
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
                    return;
                }
                input_part.push(atom);
            });
            const json = await Dumbo.fetch(context, "sdl/", {
                program: program.join('\n'),
                minizinc: !!options.minizinc,
            });
            input_part.push(Dumbo.encode_program(json.program, options.program_predicate));
            res.push(input_part);
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
