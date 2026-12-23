import {Option, type OperationContext} from "$lib/core/operation";
import {type Model, parse_atoms} from "$lib/core/atoms";

export const operation = "Index";
export const default_extra_options = {
    predicate: Option('__index__', "Predicate to wrap each atom with its index", "predicate_name"),
};

export async function apply(input: Model[], options: any, context: OperationContext): Promise<Model[]> {
    const index = context.index;

    const res = [];
    for (const part of input) {
        try {
            const atoms = part.map((atom, index) => `${options.predicate}(${index + 1}, ${atom.str})`);
            res.push(parse_atoms(atoms));
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
