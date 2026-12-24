import {type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms, error_of} from "$lib/core/atoms";

export const operation = "Input Union";
export const default_extra_options = {
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const failure = input.map(error_of).find(error => error);
    if (failure) {
        return [failure];
    }
    try {
        const program = input.flatMap(part => part)
            .map(atom => atom.str + '.').join('\n')
        const consequences = await context.clingo.search_model(program);
        return [parse_atoms(consequences)];
    } catch (error) {
        const res = [];
        context.error(error, res);
        return res;
    }
}
