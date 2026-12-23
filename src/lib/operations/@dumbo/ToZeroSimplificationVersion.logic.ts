import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import {Dumbo} from "$lib/operations/@dumbo/dumbo";
import {Base64} from "js-base64";

export const operation = "@dumbo/To Zero Simplification Version";
export const default_extra_options = {
    program_predicate: Option('__program__', "Predicate containing the Dumbo program (Base64 JSON)", "predicate_name"),
    extra_atoms_predicate: Option('', "Predicate containing extra atoms to include", "predicate_name"),
    echo_extra_atoms_predicate: Option(false, "Whether to include the extra atoms in the output", "boolean"),
    extra_atoms: Option('', "Specific extra atoms to include (e.g., specific atoms from the Herbrand Base)", "string"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const res = [];
    for (const part of input) {
        try {
            const input_part = [];
            const program = [];
            // the atoms given in the option are facts (a(1). b(X,2). ...): the server takes atoms
            const extra_atoms = options.extra_atoms.split(/\.(?=\s|$)/).map(atom => atom.trim()).filter(atom => atom !== '');
            part.forEach(atom => {
                if (atom.predicate === options.program_predicate) {
                    program.push(Base64.decode(atom.terms[0].string));
                    return;
                }
                if (atom.predicate === options.extra_atoms_predicate) {
                    extra_atoms.push(atom.terms[0].str)
                    if (!options.echo_extra_atoms_predicate) {
                        return;
                    }
                }
                input_part.push(atom);
            });
            const json = await Dumbo.fetch(context, "to-zero-simplification-version/", {
                program: program.join('\n'),
                extra_atoms,
            });
            input_part.push(Dumbo.encode_program(json.program, options.program_predicate));
            res.push(input_part);
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
