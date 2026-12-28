import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms, error_of} from "$lib/core/atoms";
import {lua_lib_expression} from "$lib/core/helpers";
import {Base64} from "js-base64";

export const operation = "@deprecated/Lua Expression @-terms";
export const default_extra_options = {
    encode_predicate: Option('__base64__', "Predicate to wrap the generated expressions in (Base64)", "predicate_name"),
    prefix: Option('expr', "Prefix for the expression labels", "string"),
};

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const content = Base64.encode(lua_lib_expression(options.prefix));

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
