import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms, error_of} from "$lib/core/atoms";

export const operation = "Extensional Relation";
export const default_extra_options = {
    height: Option(200, "Height of the editor", "number"),
    predicate: Option('__edb__', "Predicate for the extensional relation", "predicate_name"),
    instances: Option('', "Instances of the extensional relation (one per line)", "string"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const facts = options.instances.split('\n').map(line => `${options.predicate}(${line}).`).join('\n');
    const mapper = atom => atom.str + '.';
    const res = [];
    for (const part of input) {
        const failure = error_of(part);
        if (failure) {
            res.push(failure);
            continue;
        }
        try {
            const program = part.map(mapper).join('\n') + '\n' + facts;
            const model = await context.clingo.search_model(program);
            res.push(parse_atoms(model));
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
