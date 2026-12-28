/*
 * clingo 6 (built by clingo6/build.sh), run synchronously: used by the web worker of the browser and by the worker thread
 * of Node. Programs, options and reified programs are those of clingo 5, which a remote server may have: what is different
 * in clingo 6 is changed here. The Emscripten module is given by the caller.
 */
import { costs_as_text, options_of_clingo_6, reified_as_in_clingo_5, to_clingo_6 } from './core/clingo6';
import { DESCRIBE_TEMPLATES, only_on_templates, templates_for, type TemplateLibrary } from './core/templates';
import { needs_clingo_dl } from './core/theories';
import type clingo_factory from './clingo6/clingo.js';

type ClingoFactory = typeof clingo_factory;
type ClingoModule = Awaited<ReturnType<ClingoFactory>>;

export interface ClingoResult {
    Solver?: string;
    Calls: number;
    Call: {
        /** Also bounds of the cost, without a Value (while optimizing with some strategies). */
        Witnesses?: { Value?: string[], Costs?: (number | string)[], Consequences?: any, Lower?: number[] }[];
    }[];
    Models: { More: 'yes' | 'no', Number: number, Optimal?: number, Costs?: (number | string)[], Brave?: 'yes' | 'no', Consequences?: any };
    Result: 'SATISFIABLE' | 'UNSATISFIABLE' | 'UNKNOWN' | 'OPTIMUM FOUND';
    Time: { CPU: number, Model: number, Solve: number, Total: number, Unsat: number };
    Warnings: string[];
}

/** The lines written with --output=... (e.g., reify), the statements of an expanded program, or its templates. */
export interface ClingoText {
    atoms: string[];
    Warnings: string[];
}

export interface ClingoError {
    Result: 'ERROR';
    Error: string;
}

export type RunFunction = (program: string, models?: number, options?: string[]) =>
    Promise<ClingoResult | ClingoText | ClingoError>;

// exit codes of failed runs (clasp/cli/clasp_app.h): a wrong option, out of memory, internal error, syntax error
const ERROR_STATUS = [1, 33, 65, 128];

/** What is loaded only by the programs that need it. */
export interface Loaders {
    /** The core templates of dumbo-asp. */
    templates?: () => Promise<TemplateLibrary>;
    /** The engine with clingo-dl, and the parameters of its Emscripten module. */
    clingo_dl?: () => Promise<{ factory: ClingoFactory, params?: Record<string, unknown> }>;
}

/** Load clingo (it fails if the wasm cannot be loaded), and return the function to run it. */
export async function init(factory: ClingoFactory, loaders: Loaders = {}, params: Record<string, unknown> = {}): Promise<RunFunction> {
    let library: Promise<TemplateLibrary> | undefined;
    const load_library = () => library ??= (loaders.templates?.() ?? Promise.reject(new Error('they are not available here'))).catch((error) => {
        library = undefined;    // the next run tries again
        throw error;
    });
    let output: string[] = [];
    let errors: string[] = [];
    const load = (the_factory = factory, the_params = params) => the_factory({
        print: (line: string) => output.push(line),
        printErr: (line: string) => errors.push(line),
        ...the_params,
    } as Parameters<ClingoFactory>[0]);

    let clingo: Promise<ClingoModule> = load();
    await clingo;
    let clingo_dl: Promise<ClingoModule> | undefined;
    const load_clingo_dl = () => clingo_dl ??= (loaders.clingo_dl?.() ?? Promise.reject(new Error('it is not available here')))
        .then(({ factory, params }) => load(factory, params)).catch((error) => {
            clingo_dl = undefined;      // the next run tries again
            throw error;
        });

    return async (program, models = 1, given_options = []) => {
        const options = options_of_clingo_6(given_options);
        output = [];
        errors = [];
        // atoms in the order of the program, as in clingo 5: clingo 6 sorts them (e.g., the columns of a chart)
        // with --outf=2 (JSON), the text of --output=... would be mixed with the JSON: --outf=3 writes only the text
        const is_text = options.some(option => option.startsWith('--convert='));
        const error = (message: string): ClingoError => ({ Result: 'ERROR', Error: errors.join('\n').trim() || message });

        let templates: string;
        try {
            templates = await templates_for(program, load_library);
        } catch (exception) {
            return error(`Cannot load the templates of dumbo-asp (${exception}). Check your connection.`);
        }

        const is_on_templates = only_on_templates(options);
        const with_theory = !is_on_templates && needs_clingo_dl(program, templates);
        if (with_theory && is_text) {
            return error('A program with difference constraints (&diff) cannot be reified: the constraints would be lost.');
        }
        let instance: ClingoModule;
        try {
            instance = await (with_theory ? load_clingo_dl() : clingo);
        } catch (exception) {
            return error(with_theory ? `Cannot load clingo-dl, for difference constraints (${exception}). Check your connection.` : `${exception}`);
        }

        let status: number;
        try {
            const the_program = instance.stringToNewUTF8(to_clingo_6(program));
            const the_templates = instance.stringToNewUTF8(templates);
            status = options.includes(DESCRIBE_TEMPLATES) ? instance.ccall('describe', 'number', ['pointer', 'pointer'], [the_program, the_templates]) :
                is_on_templates ? instance.ccall('expand', 'number', ['pointer', 'pointer', 'string'], [the_program, the_templates, '']) :
                instance.ccall('run', 'number', ['pointer', 'string', 'pointer'],
                    [the_program, `--outf=${is_text ? 3 : 2} --sort-atoms=no ${options.join(' ')} ${models}`, the_templates]);
        } catch (exception) {
            // e.g., out of memory: the instance cannot be used any more
            if (with_theory) {
                clingo_dl = undefined;
            } else {
                clingo = load();
                clingo.catch(() => { /* reported by the next run */ });
            }
            errors.push(`clingo crashed (${exception})`);
            return error('');
        }
        if (ERROR_STATUS.includes(status)) {
            return error(`clingo failed with status ${status}`);
        }
        const Warnings = errors.join('\n').split('\n\n');
        if (is_on_templates) {
            return { atoms: output, Warnings };
        }
        if (is_text) {
            return { atoms: options.includes('--convert=reify') ? reified_as_in_clingo_5(output) : output, Warnings };
        }
        try {
            const result = JSON.parse(costs_as_text(output.join('')));
            delete result.Input;
            if (with_theory) {
                // a value can be already in the input, from an operation above
                for (const witness of (result as ClingoResult).Call.flatMap(({ Witnesses }) => Witnesses ?? [])) {
                    if (witness.Value) witness.Value = [...new Set(witness.Value)];
                }
            }
            return { ...result, Warnings };
        } catch (exception) {
            return error(`Cannot read the output of clingo (${exception})`);
        }
    };
}
