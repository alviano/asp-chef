import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";
import {split_with_limit} from "$lib/core/helpers";

export const operation = "Javascript";
export const default_extra_options = {
    height: Option(500, "Height of the editor", "number"),
    code: Option('', "Javascript code to execute", "string"),
    options: {},
};

export const TYPES = `
bool
color
date
datetime-local
email
month
number
password
range
search
tel
text
time
url
week
`.trim().split('\n');

/** An option that the code declares, shown as a field. */
export interface CodeOption {
    name: string;
    type: string;
    placeholder: string;
    default: string | boolean;
}

// the value of a bool option: "true" is true, anything else (e.g., "false" or no value) is false
const to_bool = (value: unknown) => typeof value === "boolean" ? value : String(value ?? "").trim().toLowerCase() === "true";

/** The options in the answer of the code to "DESCRIBE", as lines `NAME|TYPE|PLACEHOLDER|DEFAULT`; code that ignores it gives models, or anything. */
export function declared_options(described: any): CodeOption[] {
    const lines = Array.isArray(described) ? described : described?.options;
    return !Array.isArray(lines) ? [] : lines.filter(line => typeof line === "string").map(line => {
        const [name, type, placeholder = "", value = ""] = split_with_limit(line, "|", 4);
        return {name, type: TYPES.includes(type) ? type : "text", placeholder, default: type === "bool" ? to_bool(value) : value};
    });
}

/** The values for the code: the default ones for the options that the recipe does not have yet. */
export function with_defaults(values: Record<string, unknown> | undefined, declared: CodeOption[]): Record<string, unknown> {
    const res = {...values};
    for (const {name, type, default: value} of declared) {
        if (!Object.hasOwn(res, name)) {
            res[name] = value;
        } else if (type === "bool") {
            res[name] = to_bool(res[name]);
        }
    }
    return res;
}

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    if (!options.code) {
        return input;
    }

    // the ingredient in the page asks the code for its options, and shows them; elsewhere (the command line, a nested recipe)
    // the code is asked here, if it can answer
    let declared = await context.show() as CodeOption[] | undefined;
    if (!Array.isArray(declared)) {
        declared = !options.code.includes("DESCRIBE") ? [] :
            await context.run_javascript(options.code, [], "DESCRIBE").then(declared_options, () => []);
    }

    try {
        return await context.run_javascript(options.code, input, with_defaults(options.options, declared));
    } catch (error) {
        const res = [...input];
        context.error(error, res);
        return res;
    }
}
