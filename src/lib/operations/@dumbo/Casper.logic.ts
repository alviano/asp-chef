import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms} from "$lib/core/atoms";
import {Dumbo} from "$lib/operations/@dumbo/dumbo";
import {Base64} from "js-base64";

export const operation = "@dumbo/Casper";
export const default_extra_options = {
    program_predicate: Option('__program__', "Predicate containing the Casper program (Base64 JSON)", "predicate_name"),
    echo: Option(false, "Whether to include the original program in the output", "boolean"),
    enumerate: Option(false, "Whether to enumerate multiple answer sets (if found)", "boolean"),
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
                    if (!options.echo) {
                        return;
                    }
                }
                input_part.push(atom);
            });
            const json = await Dumbo.fetch(context, "casper/", {
                uuid: context.config.remote_uuid,
                program: program.join('\n'),
                enumerate: options.enumerate,
                timeout: context.config.clingo_timeout,
            });
            const new_models = json.models.map(model => {
                const new_model = parse_atoms(model);
                new_model.push(...input_part);
                return new_model;
            });
            res.push(...new_models);
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
