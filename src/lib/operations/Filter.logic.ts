import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "Filter";
export const default_extra_options = {
    pattern: Option('', "Regex pattern to filter atoms (case-insensitive)", "string"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, _context: OperationContext): Promise<Model[]> {
    return input.map(part => {
        return part.filter(atom => atom.str.match(new RegExp(options.pattern, 'i')) );
    });
}
