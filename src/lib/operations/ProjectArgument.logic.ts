import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms, error_of} from "$lib/core/atoms";

export const operation = "Project Argument";
export const default_extra_options = {
    index: Option(1, "Index of the argument to project (remove) from each atom", "number"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {

    const mapper =
        atom => {
            return atom.predicate !== undefined && atom.terms ? `${atom.strongly_negated ? '-' : ''}${atom.predicate}(` + atom.terms.filter(
                (term, index) => index + 1 !== options.index
            ).map(term => term.str).join(',') + ').' : atom.str + '.'
        }
    ;
    const res = [];
    for (const part of input) {
        const failure = error_of(part);
        if (failure) {
            res.push(failure);
            continue;
        }
        try {
            const model = await context.clingo.search_model(part.map(mapper).join('\n'));
            res.push(parse_atoms(model));
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
