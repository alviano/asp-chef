import {ClingoFailure} from "$lib/core/clingo_errors";
import {computed2term} from "$lib/core/decimals";
import {quote} from "$lib/core/json_terms";
import {Option, type OperationContext, type Options} from "$lib/core/operation";
// the Model of minizinc is a MiniZinc model: models of atoms are AtomModel here
import {decode_content, type Model as AtomModel, parse_atom, error_of} from "$lib/core/atoms";
// a fixed version: a new release must not change (or break) the recipes, nor run in the app, before it is tested here
const MINIZINC_URL = 'https://cdn.jsdelivr.net/npm/minizinc@4.6.1/dist/minizinc.mjs';

export const operation = "MiniZinc";
export const default_extra_options = {
    height: Option(200, "Height of the result container", "number"),
    model: Option('', "MiniZinc model code", "string"),
    number: Option(1, "Number of models to search for", "number"),
    raises: Option(true, "Whether to report errors", "boolean"),
    decode_predicate: Option('__base64__', "Predicate to decode from Base64 before adding it to the MiniZinc data", "predicate_name"),
    input_predicate: Option('__input__', "Predicate containing input data for MiniZinc", "predicate_name"),
    output_predicate: Option('__output__', "Predicate to use for output values from MiniZinc", "predicate_name"),
    echo: Option(false, "Include the input data in the output", "boolean"),
};

/** An error of MiniZinc, with where it is in the model (columns start from 1, and the last one is included). */
function minizinc_failure(error, program: string) {
    // an error in the library, or without a position, is where the model called it
    const {firstLine: line, firstColumn: column, lastLine, lastColumn} = [error.location, ...(error.stack ?? []).map(({location}) => location).reverse()]
        .find(location => /^_mzn_\d+\.mzn$/.test(location?.filename ?? '')) ?? {};
    const message = error.message.trim();
    return line === undefined ? new Error(message) :
        new ClingoFailure(`<string>:${line}:${column}-${lastLine > line ? `${lastLine}:` : ''}${lastColumn + 1}: error: ${message}`, program, 'the MiniZinc model');
}

// Whether the program may have floats (float, 1.5, 1e3), or an objective: only then MiniZinc is asked about them
const FLOATS = /\bfloat\b|\d\.\d|\d[eE][-+]?\d/;
const OBJECTIVE = /\b(minimize|maximize)\b/;

/**
 * The names of the float variables (their values are decimals also if they are integers: 3.0 is 3 in the solution), and
 * whether the solutions have a cost.
 */
async function describe_model(minizinc_model, program: string, timeout: number): Promise<{floats: Set<string>, optimize: boolean}> {
    if (!FLOATS.test(program) && !OBJECTIVE.test(program)) {
        return {floats: new Set(), optimize: false};
    }
    let timer;
    try {
        const {output, method} = await Promise.race([
            minizinc_model.interface({options: {solver: 'gecode'}}),
            new Promise<never>((_resolve, reject) => { timer = setTimeout(reject, timeout * 1000); }),
        ]);
        return {floats: new Set(Object.keys(output).filter(name => output[name].type === "float")), optimize: method !== 'sat'};
    } catch {
        return {floats: new Set(), optimize: false};   // the error is reported by solve()
    } finally {
        clearTimeout(timer);
    }
}

/** An element of an enum, as MiniZinc writes it: R, or C(R) and to_enum(C,1) for those made from others. */
function enum_text(value): string {
    if (typeof value !== 'object') {
        return String(value);
    }
    return value.c !== undefined ? `${value.c}(${enum_text(value.e)})` :
        value.i !== undefined ? `to_enum(${value.e},${value.i})` : String(value.e);
}

function process_output(output_predicate, variable, value, is_float) {
    const process_output_value = value => typeof value === "number" ? computed2term(value, is_float) :
        Array.isArray(value) ? value.map(process_output_value) :     // an interval of a set
            typeof value === "object" ? quote(enum_text(value)) : value;
    if (value === null) {       // an optional variable without value
        return [parse_atom(`${output_predicate}("${variable}", value)`)];
    }
    if (Array.isArray(value)) {
        if (value.length > 0 && Array.isArray(value[0])) {
            return [parse_atom(`${output_predicate}("${variable}", array2d)`)].concat(value.flatMap(
                (element, outer_index) => element.flatMap(
                    (element, inner_index) => element === null ? [] :
                        parse_atom(`${output_predicate}("${variable}", ${outer_index+1}, ${inner_index+1}, ${process_output_value(element)})`)
                )
            ));
        }
        return [parse_atom(`${output_predicate}("${variable}", array)`)].concat(value.flatMap(
            (element, index) => element === null ? [] : parse_atom(`${output_predicate}("${variable}", ${index+1}, ${process_output_value(element)})`)
        ));
    } else if (Object.hasOwn(value, "set")) {
        return [parse_atom(`${output_predicate}("${variable}", set)`)].concat(value.set.map(
            element => parse_atom(`${output_predicate}("${variable}", ${process_output_value(element)})`)
        ));
    }
    return [
        parse_atom(`${output_predicate}("${variable}", value)`),
        parse_atom(`${output_predicate}("${variable}", ${process_output_value(value)})`)
    ];
}

// the name of a variable: a string ("n") or a constant (n)
function variable_name(term) {
    return term.string ?? term.str;
}

const INPUT_FORMAT = 'declare each variable with __input__("name", value), __input__("name", array), ' +
    '__input__("name", array2d) or __input__("name", set), then give its values: __input__("name", 10); ' +
    '__input__("name", index, 10); __input__("name", row, column, 10); __input__("name", element) or ' +
    '__input__("name", from, to)';

// decimals are numbers; float("1.5") is of version 1, real("1.5") is given by @expr
function process_input_value(term) {
    return ["float", "real"].includes(term.functor) ? Number.parseFloat(term.terms[0].string) : term.number;
}

// In the browser, MiniZinc comes from a CDN (in Node, from its package, of the same version: src/lib/node/minizinc.ts): loaded when the operation first runs, not when the app starts. Its workers are started
// (and their WebAssembly loaded) before the first run, so that the loading does not count toward the timeout.
let minizinc: Promise<any> | undefined;

function load_minizinc() {
    if (minizinc === undefined) {
        minizinc = import(/* @vite-ignore */ MINIZINC_URL).then(async module => {
            await module.init();
            return module;
        });
        minizinc.catch(() => { minizinc = undefined; });   // try again next time
    }
    return minizinc;
}

export async function apply(input: AtomModel[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<AtomModel[]> {
    const { Model } = await (context.load_minizinc ?? load_minizinc)();
    const res = [];
    for (const part of input) {
        const failure = error_of(part);
        if (failure) {
            res.push(failure);
            continue;
        }
        const ignored_atoms = [];
        const input_atoms = [];
        try {
            const minizinc_model = new Model();

            const program = part.map(atom => {
                if (atom.predicate === options.decode_predicate) {
                    if (options.echo) {
                        ignored_atoms.push(atom);
                    }
                    return decode_content(atom);
                }
                if (options.input_predicate && atom.predicate === options.input_predicate) {
                    input_atoms.push(atom);
                    if (!options.echo) {
                        return null;
                    }
                }
                ignored_atoms.push(atom);
                return null;
            }).filter(element => element !== null).join('\n') + '\n' + options.model;
            minizinc_model.addString(program);

            const input_variable_type = {};
            const input_variable_value = {};
            input_atoms.filter(atom => {
                if (atom.terms.length === 2 && ["value", "array", "array2d", "set"].includes(atom.terms[1].functor)) {
                    input_variable_type[variable_name(atom.terms[0])] = atom.terms[1].str;
                    if (atom.terms[1].functor === "set") {
                        input_variable_value[variable_name(atom.terms[0])] = {set: []};  // the JSON of a set
                    } else if (atom.terms[1].functor !== "value") {
                        input_variable_value[variable_name(atom.terms[0])] = [];
                    }
                    return false;
                }
                return true;
            }).forEach(atom => {
                const name = atom.terms.length > 0 ? variable_name(atom.terms[0]) : undefined;
                const type = input_variable_type[name];
                const arity = {value: [2], array: [3], array2d: [4], set: [2, 3]}[type];
                if (arity === undefined) {
                    throw Error(`unexpected ${atom.str}: ${name === undefined ? 'no variable' : `the type of variable ${name} is not declared`} (${INPUT_FORMAT})`);
                }
                if (!arity.includes(atom.terms.length)) {
                    throw Error(`unexpected ${atom.str} for variable ${name} of type ${type} (${INPUT_FORMAT})`);
                }
                if (type === "value") {
                    input_variable_value[name] = process_input_value(atom.terms[1]);
                } else if (type === "array") {
                    input_variable_value[name][atom.terms[1].number - 1] = process_input_value(atom.terms[2]);
                } else if (type === "array2d") {
                    if (input_variable_value[name][atom.terms[1].number - 1] === undefined) {
                        input_variable_value[name][atom.terms[1].number - 1] = [];
                    }
                    input_variable_value[name][atom.terms[1].number - 1][atom.terms[2].number - 1] = process_input_value(atom.terms[3]);
                } else if (atom.terms.length === 2) {
                    input_variable_value[name].set.push(process_input_value(atom.terms[1]));
                } else {
                    input_variable_value[name].set.push([  // an interval
                        process_input_value(atom.terms[1]),
                        process_input_value(atom.terms[2]),
                    ]);
                }
            });
            if (Object.keys(input_variable_value).length > 0) {
                minizinc_model.addJson(input_variable_value);
            }

            const timeout = context.config.clingo_timeout;
            const {floats, optimize} = await describe_model(minizinc_model, program, timeout);
            const solve = minizinc_model.solve({
                options: {
                    solver: 'gecode',
                    'time-limit': timeout * 1000,  // milliseconds (not enforced in the browser: see below)
                    // with an objective, the solutions are better and better: all of them are asked, to have the best ones
                    'num-solutions': optimize ? 0 : options.number,
                    'intermediate': false,
                    'no-optimize': true,
                }
            });
            let failure_of_model;
            const solutions = [];
            solve.on('error', error => { failure_of_model ??= error; });
            solve.on('solution', solution => {
                solutions.push(solution.output.json);
                if (optimize && options.number > 0 && solutions.length > options.number) {
                    solutions.shift();
                }
            });
            // the solver runs in a worker of MiniZinc, terminated after the timeout (as for clingo)
            let timed_out = false;
            const timer = setTimeout(() => {
                timed_out = true;
                solve.cancel();
            }, timeout * 1000);
            try {
                const {status} = await solve;
                // MiniZinc can stop at its own limit, before the timer: no answer, or not all that was asked (or not the best one)
                const complete = !optimize && options.number > 0 && solutions.length >= options.number;
                timed_out ||= !failure_of_model && (status === 'UNKNOWN' || (status === 'SATISFIED' && !complete));
                if (timed_out) {
                    throw new Error('stopped');
                }
            } catch (error) {
                throw timed_out ? new Error(`TIMEOUT ${timeout} seconds (it can be increased with a Set Timeout ingredient)`) :
                    failure_of_model?.message ? minizinc_failure(failure_of_model, program) : error;
            } finally {
                clearTimeout(timer);
            }
            res.push(...solutions.map(solution => ignored_atoms.concat(Object.entries(solution)
                .flatMap(([key, value]) => process_output(options.output_predicate, key, value, floats.has(key))))));
        } catch (error) {
            context.error(error instanceof ClingoFailure ? error : error.message || error, res);
        }
    }
    return res;
}
