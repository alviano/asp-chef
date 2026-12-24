import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms, error_of} from "$lib/core/atoms";

export const operation = "Merge";
export const default_extra_options = {
    predicate: Option('__model__', "Predicate to wrap merged atoms in, identifying the model index", "predicate_name"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const res = [];
    for (let part_index = 0; part_index < input.length; part_index++) {
        const part = input[part_index];
        const failure = error_of(part);
        if (failure) {
            res.push(failure);
            continue;
        }
        try {
            const model = await context.clingo.search_model(`${options.predicate}(${part_index + 1}).` + part.map(atom => `${options.predicate}(${part_index + 1}, ${atom.str}).`).join('\n'));
            res.push(parse_atoms(model));
        } catch (error) {
            context.error(error, res);
        }
    }
    return [res.flatMap(model => model)];
}
