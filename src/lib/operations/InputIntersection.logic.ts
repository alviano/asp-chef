import {type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms, error_of} from "$lib/core/atoms";

export const operation = "Input Intersection";
export const default_extra_options = {
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const failure = input.map(error_of).find(error => error);
    if (failure) {
        return [failure];
    }
    try {
        const program = input.flatMap((part, index) => {
            return part.map(atom => `__shown__(${atom.str}) :- __model__(${index + 1}).`)
        }).join('\n') + '\n#show __shown__/1.\n{__model__(1..' + input.length + ')} = 1.';
        const consequences = await context.clingo.cautious_consequences(program);
        // not `#show X : __shown__(X)`: clingo 6 has a condition for each rule, and none of them is a consequence
        return [parse_atoms(consequences.map(atom => atom.slice('__shown__('.length, -1)))];
    } catch (error) {
        const res = [];
        context.error(error, res);
        return res;
    }
}
