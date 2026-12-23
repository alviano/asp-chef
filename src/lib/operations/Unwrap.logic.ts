import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms} from "$lib/core/atoms";

export const operation = "Unwrap";
export const default_extra_options = {
    predicate: Option('__atom__', "The predicate to unwrap (the first term will be extracted)", "predicate_name"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const res = [];
    for (const part of input) {
        try {
            const model = await context.clingo.search_model(part.map(atom => `${atom.str}.`).join('\n') + `\n#show.\n#show Atom : ${options.predicate}(Atom).`);
            res.push(parse_atoms(model));
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
