import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms, error_of} from "$lib/core/atoms";

export const operation = "Split";
export const default_extra_options = {
    predicate: Option('__model__', "Predicate to split models by (one model for each Index in __model__(Index), with the atoms of __model__(Index, Atom))", "predicate_name"),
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
            const models = await context.clingo.search_models(part.map(atom => `${atom.str}.`).join('\n') + `
{${options.predicate}'(Index) : ${options.predicate}(Index)} = 1.
#show.
#show Atom : ${options.predicate}'(Index), ${options.predicate}(Index, Atom).
            `, 0, false);
            res.push(...models.map(model => parse_atoms(model)));
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
