import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, error_of} from "$lib/core/atoms";

export const operation = "@deprecated/Remove Errors";
export const default_extra_options = {
    filter: Option("", "Regex pattern (case-insensitive) of the errors to remove (empty: all errors)", "string"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, _context: OperationContext): Promise<Model[]> {
    return input.filter(part =>
        part.length !== 1 ||
        !(error_of(part) || String(part[0].str).startsWith('Error: ')) ||
        !String(part[0].str).match(new RegExp(options.filter, 'i'))
    );
}
