import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atoms, error_of} from "$lib/core/atoms";
import {ClingoFailure} from "$lib/core/clingo_errors";
import {Base64} from "js-base64";

export const operation = "Lua @-terms";
export const default_extra_options = {
    height: Option(200, "Height of the result container", "number"),
    content: Option('', "Lua @-terms definitions", "string"),
    encode_predicate: Option('__base64__', "Predicate to wrap the definitions in (Base64)", "predicate_name"),
};

/** clingo looks for the end of a script also in the strings and in the comments of Lua: the rest would not be Lua. */
function check_end(content: string) {
    const end = content.indexOf('#end');
    // more scripts, each with its end but the last one, are fine
    if (end !== -1 && !/#script\b/.test(content.slice(end))) {
        const before = content.slice(0, end).split('\n');
        const column = [...before[before.length - 1]].length + 1;
        throw new ClingoFailure(`<string>:${before.length}:${column}-${column + 4}: error: \`#end\` ends the script, also in a string or ` +
            'in a comment: remove it (it is added after the code), or write "#" .. "end" in a string', content);
    }
}

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const content = Base64.encode(`
#script (lua)

${options.content}

#end.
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
            check_end(options.content);
            const program = part.map(mapper).join('\n') + encoded_content;
            const model = await context.clingo.search_model(program);
            res.push(parse_atoms(model));
        } catch (error) {
            context.error(error, res);
        }
    }
    return res;
}
