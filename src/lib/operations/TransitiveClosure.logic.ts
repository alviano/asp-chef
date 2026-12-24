import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms, error_of} from "$lib/core/atoms";
import {Base64} from "js-base64";

export const operation = "Transitive Closure";
export const default_extra_options = {
    input_predicate: Option('input_predicate', "Predicate representing the input relation", "predicate_name"),
    closure_predicate: Option('closure_predicate', "Predicate representing the transitive closure relation", "predicate_name"),
    encode_predicate: Option('__base64__', "Predicate to wrap the generated ASP program in", "predicate_name"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    await context.show(input);

    const content = Base64.encode(`
${options.closure_predicate}(X,Y) :- ${options.input_predicate}(X,Y).
${options.closure_predicate}(X,Z) :- ${options.closure_predicate}(X,Y); ${options.input_predicate}(Y,Z).
            `.trim());
    const encoded_content = `${options.encode_predicate}("${content}").`;
    const mapper = atom => atom.str + '.';
    const res = [];
    for (const part of input) {
        const failure = error_of(part);
        if (failure) {
            res.push(failure);
            continue;
        }
        try {
            const program = part.map(mapper).join('\n') + encoded_content;
            const model = await context.clingo.search_model(program);
            res.push(parse_atoms(model));
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
