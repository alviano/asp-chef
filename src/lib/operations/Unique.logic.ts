import {Option, type OperationContext, type Options} from "$lib/core/operation";
import type {Model} from "$lib/core/atoms";

export const operation = "Unique";
export const default_extra_options = {
    ignored_predicates: Option([], "List of predicates to ignore when checking for model uniqueness", "predicate_name[]"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);

    const res = [];
    const models = new Set<string>();
    for (const part of input) {
        const key = part.filter(atom => !options.ignored_predicates.includes(atom.predicate))
            .map(atom => atom.str).toString();
        if (!models.has(key)) {
            models.add(key);
            res.push(part);
        }
    }
    return res;
}
