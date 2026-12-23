import {type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms} from "$lib/core/atoms";

export const operation = "Input Intersection";
export const default_extra_options = {
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    try {
        const program = input.flatMap((part, index) => {
            return part.map(atom => `#show ${atom.str} : __model__(${index + 1}).`)
        }).join('\n') + '\n#show.\n{__model__(1..' + input.length + ')} = 1.';
        const consequences = await context.clingo.cautious_consequences(program);
        return [parse_atoms(consequences)];
    } catch (error) {
        return [[{str: error}]];
    }
}
