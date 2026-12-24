import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms, error_of} from "$lib/core/atoms";

export const operation = "Wrap";
export const default_extra_options = {
    predicate: Option('__atom__', "Predicate to wrap each atom with", "predicate_name"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const res = [];
    for (const part of input) {
        const failure = error_of(part);
        if (failure) {
            res.push(failure);
            continue;
        }
        try {
            const model = await context.clingo.search_model(part.map(atom => `${options.predicate}(${atom.str}).`).join('\n'));
            res.push(parse_atoms(model));
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
