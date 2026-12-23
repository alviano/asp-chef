import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "Remove Errors";
export const default_extra_options = {
    filter: Option("", "Regex pattern to filter error messages (if matched, error is NOT removed)", "string"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, _context: OperationContext): Promise<Model[]> {
    return input.filter(part =>
        part.length !== 1 ||
        !String(part[0].str).startsWith('Error: ') ||
        !String(part[0].str).match(new RegExp(options.filter, 'i'))
    );
}
