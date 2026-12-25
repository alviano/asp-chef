/*
 * clingo (the single-threaded build of clingo-wasm), run synchronously: used by the web worker of the browser and by the
 * worker thread of Node. The runner of the package is not used, because it does not support --output=reify, and does not
 * recover from a crash. The Emscripten module is given by the caller: the package does not export it.
 */
import type clingo_factory from '../../node_modules/clingo-wasm/dist/clingo.js';

type ClingoFactory = typeof clingo_factory;
type ClingoModule = Awaited<ReturnType<ClingoFactory>>;

export interface ClingoResult {
    Solver?: string;
    Calls: number;
    Call: {
        /** Also bounds of the cost, without a Value (while optimizing with some strategies). */
        Witnesses?: { Value?: string[], Costs?: number[], Consequences?: any, Lower?: number[] }[];
    }[];
    Models: { More: 'yes' | 'no', Number: number, Optimal?: number, Costs?: number[], Brave?: 'yes' | 'no', Consequences?: any };
    Result: 'SATISFIABLE' | 'UNSATISFIABLE' | 'UNKNOWN' | 'OPTIMUM FOUND';
    Time: { CPU: number, Model: number, Solve: number, Total: number, Unsat: number };
    Warnings: string[];
}

/** The lines written with --output=... (e.g., reify). */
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

/** Load clingo (it fails if the wasm cannot be loaded), and return the function to run it. */
export async function init(factory: ClingoFactory, params: Record<string, unknown> = {}): Promise<RunFunction> {
    let output: string[] = [];
    let errors: string[] = [];
    const load = () => factory({
        print: (line: string) => output.push(line),
        printErr: (line: string) => errors.push(line),
        ...params,
    } as Parameters<ClingoFactory>[0]);

    let clingo: Promise<ClingoModule> = load();
    await clingo;

    return async (program, models = 1, options = []) => {
        const instance = await clingo;
        output = [];
        errors = [];
        // with --outf=2 (JSON), the text of --output=... would be mixed with the JSON: --outf=3 writes only the text
        const is_text = options.some(option => option.startsWith('--output='));
        const error = (message: string): ClingoError => ({ Result: 'ERROR', Error: errors.join('\n').trim() || message });

        let status: number;
        try {
            status = instance.ccall('run', 'number', ['string', 'string'],
                [program, `--outf=${is_text ? 3 : 2} ${options.join(' ')} ${models}`]);
        } catch (exception) {
            // e.g., an error in Lua code: the instance cannot be used any more
            clingo = load();
            clingo.catch(() => { /* reported by the next run */ });
            errors.push(`clingo crashed (${exception})` +
                (/#script\s*\(\s*lua\s*\)/.test(program) ? ': is there an error in the Lua code?' : ''));
            return error('');
        }
        if (ERROR_STATUS.includes(status)) {
            return error(`clingo failed with status ${status}`);
        }
        const Warnings = errors.join('\n').split('\n\n');
        if (is_text) {
            return { atoms: output, Warnings };
        }
        try {
            const result = JSON.parse(output.join(''));
            delete result.Input;
            return { ...result, Warnings };
        } catch (exception) {
            return error(`Cannot read the output of clingo (${exception})`);
        }
    };
}
