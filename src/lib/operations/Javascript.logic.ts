import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model} from "$lib/core/atoms";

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

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    if (!options.code) {
        return input;
    }

    await context.show();

    try {
        return await context.run_javascript(options.code, input, options.options);
    } catch (error) {
        const res = [...input];
        context.error(error, res);
        return res;
    }
}
