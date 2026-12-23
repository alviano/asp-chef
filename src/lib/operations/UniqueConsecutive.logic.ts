import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

export const operation = "Unique Consecutive";
export const default_extra_options = {
    ignored_predicates: Option([], "List of predicates to ignore when checking for consecutive uniqueness", "predicate_name[]"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {

    await context.show(input);

    const res = [];
    let previous_model = null;
    for (let index = 0; index < input.length; index++) {
        const part = input[index];
        const key = part.filter(atom => !options.ignored_predicates.includes(atom.predicate))
            .map(atom => atom.str).toString();
        if (previous_model !== key) {
            res.push(part);
        }
        previous_model = key;
    }
    return res;
}
