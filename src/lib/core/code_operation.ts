// The operations that run code of the user on the models: Javascript and @preview/Python. No Svelte, no DOM.
import { type Model, parse_atom } from '$lib/core/atoms';
import { ClingoFailure } from '$lib/core/clingo_errors';
import { CodeError, type CodeProblem } from '$lib/core/code_error';
import type { OperationContext } from '$lib/core/operation';
import { split_with_limit } from '$lib/core/helpers';
import { TaskStopped } from '$lib/core/task_runner';

/** An option that the code declares, shown as a field. */
export interface CodeOption {
    name: string;
    type: string;
    placeholder: string;
    default: string | boolean;
}

/** What the code says of itself, if asked with "DESCRIBE" in the place of its options. */
export interface CodeDescription {
    name?: string;
    doc?: string;
    options: CodeOption[];
}

export const TYPES = ['bool', 'color', 'date', 'datetime-local', 'email', 'month', 'number', 'password', 'range', 'search', 'tel',
    'text', 'time', 'url', 'week'];

/** The value of a bool option: "true" is true, anything else (e.g., "false" or no value) is false. */
const to_bool = (value: unknown) => typeof value === 'boolean' ? value : String(value ?? '').trim().toLowerCase() === 'true';

/** The options in lines `NAME|TYPE|PLACEHOLDER|DEFAULT`; code that ignores "DESCRIBE" gives models, or anything. */
export function declared_options(lines: unknown): CodeOption[] {
    return !Array.isArray(lines) ? [] : lines.filter(line => typeof line === 'string').map(line => {
        const [name, type, placeholder = '', value = ''] = split_with_limit(line, '|', 4);
        return { name, type: TYPES.includes(type) ? type : 'text', placeholder, default: type === 'bool' ? to_bool(value) : value };
    });
}

export function description_of(described: any): CodeDescription {
    return {
        name: described?.name,
        doc: described?.doc,
        options: declared_options(Array.isArray(described) ? described : described?.options),
    };
}

/** The values for the code: the default ones for the options that the recipe does not have yet. */
export function with_defaults(values: Record<string, unknown> | undefined, declared: CodeOption[]): Record<string, unknown> {
    const res = { ...values };
    for (const { name, type, default: value } of declared) {
        if (!Object.hasOwn(res, name)) {
            res[name] = value;
        } else if (type === 'bool') {
            res[name] = to_bool(res[name]);
        }
    }
    return res;
}

function shown(value: unknown): string {
    const text = JSON.stringify(value) ?? String(value);
    return text.length > 60 ? `${text.slice(0, 60)}...` : text;
}

/** The models that the code returned. */
export function models_of(result: unknown): Model[] {
    if (result === undefined) {
        throw new Error('The code returned nothing (is a return statement missing?)');
    }
    if (!Array.isArray(result)) {
        throw new Error(`The code must return a list of models, and not ${shown(result)}`);
    }
    return result.map((model, i) => {
        if (!Array.isArray(model)) {
            throw new Error(`The code must return a list of models, each a list of atoms: model ${i + 1} is ` +
                (typeof model?.str === 'string' ? `the atom ${model.str} (to give one model, return it between [ and ])` : shown(model)));
        }
        return model.map((atom, j) => {
            if (typeof atom?.str !== 'string') {
                throw new Error(`The code must return a list of models, each a list of atoms with their text in str: atom ${j + 1} of model ${i + 1} is ${shown(atom)}`);
            }
            return parse_atom(atom.str);
        });
    });
}

function failure_of({ message, line, column = 1, end_column = 0 }: CodeProblem, code: string, language: string): Error {
    return line === undefined ? new Error(message) :
        new ClingoFailure(`<string>:${line}:${column}-${Math.max(end_column, column + 1)}: ${message}`, code, `the ${language} code`);
}

/** The logic of an operation: `run` gives what the code returns, for the models and the options, or for no model and "DESCRIBE". */
export async function run_code(input: Model[], { code, options }: { code: string, options: any }, context: OperationContext, language: string,
    run: (input: Model[], options: unknown) => Promise<unknown>): Promise<Model[]> {
    if (!code) {
        return input;
    }
    // the ingredient in the page asks the code for its options, and shows them; elsewhere (the command line, a nested recipe)
    // the code is asked here, if it can answer
    let declared = await context.show() as CodeOption[] | undefined;
    if (!Array.isArray(declared)) {
        declared = !code.includes('DESCRIBE') ? [] :
            await run([], 'DESCRIBE').then(described => description_of(described).options, () => []);
    }
    try {
        return models_of(await run(input, with_defaults(options, declared)));
    } catch (error) {
        if (error instanceof TaskStopped) {
            return input;       // the recipe was changed, and it runs again
        }
        const res = [...input];
        context.error(error instanceof CodeError ? failure_of(error.problem, code, language) : error, res);
        return res;
    }
}

const FRAME = /(?:<anonymous>|> (?:Async)?Function):(\d+):(\d+)/;

/** An error thrown by JavaScript code: its place is in the stack, in the function made of the code (that has two lines more). */
export function javascript_problem({ err, stack }: { err: string, stack?: string }, code: string): CodeProblem {
    const [, line, column] = FRAME.exec(stack ?? '')?.map(Number) ?? [];
    const text = code.split('\n')[line - 3];
    if (text === undefined) {
        return { message: err };
    }
    // columns are characters
    const start = [...text.slice(0, column - 1)].length + 1;
    const word = /^[\w$]+/.exec(text.slice(column - 1))?.[0].length ?? 1;
    return { message: err, line: line - 2, column: start, end_column: start + word };
}
