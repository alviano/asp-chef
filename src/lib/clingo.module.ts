/*
 * clingo 6 (built by clingo6/build.sh), run synchronously: used by the web worker of the browser and by the worker thread
 * of Node. Programs, options and reified programs are those of clingo 5, which a remote server may have: what is different
 * in clingo 6 is changed here. The Emscripten module is given by the caller.
 */
import { costs_as_text, options_of_clingo_6, reified_as_in_clingo_5, to_clingo_6 } from './core/clingo6';
import { incremental } from './core/incremental';
import { DESCRIBE_TEMPLATES, only_on_templates, templates_for, type TemplateLibrary } from './core/templates';
import { take_cost, take_exact_cost, THEORIES, theory_of, type Theory } from './core/theories';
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

/** For clingo-lpx, written as the warnings of clingo. */
function no_best_value(program: string): string {
    const lines = program.slice(0, Math.max(0, program.search(/&\s*(minimize|maximize)/))).split('\n');
    return `<string>:${lines.length}:${[...lines.at(-1)!].length + 1}: info: the objective has no best value in some models: its variables can grow or decrease forever`;
}
/** Each model has to be better than the previous one: for clingo-lpx, that otherwise finds the best values of each model. */
const IMPROVE = '--improve';

// exit codes of failed runs (clasp/cli/clasp_app.h): a wrong option, out of memory, internal error, syntax error
const ERROR_STATUS = [1, 33, 65, 128];

/** What is loaded only by the programs that need it. */
export interface Loaders {
    /** The core templates of dumbo-asp. */
    templates?: () => Promise<TemplateLibrary>;
    /** The engines with the solver of a theory, and the parameters of their Emscripten modules. */
    theories?: Partial<Record<Theory, () => Promise<{ factory: ClingoFactory, params?: Record<string, unknown> }>>>;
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
    const with_theories: Partial<Record<Theory, Promise<ClingoModule>>> = {};
    const load_theory = (theory: Theory) => with_theories[theory] ??= (loaders.theories?.[theory]?.() ?? Promise.reject(new Error('it is not available here')))
        .then(({ factory, params }) => load(factory, params)).catch((error) => {
            delete with_theories[theory];       // the next run tries again
            throw error;
        });

    /** The costs that are not integers or decimals, as fractions. */
    const exact_costs = new WeakMap<object, string>();
    /** The results of incremental programs that needed more steps. */
    const in_steps = new WeakSet<string[]>();

    const run_once: RunFunction = async (program, models = 1, given_options = []) => {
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
        const theory = is_on_templates ? undefined : theory_of(program, templates);
        if (theory && is_text) {
            return error(`A program with ${THEORIES[theory].what} cannot be reified: only their solver knows what they mean.`);
        }
        const steps = is_on_templates || is_text ? undefined : incremental(program, templates);
        if (steps) {
            program += steps.include;
            options.unshift(...steps.options);      // those that are given are after them
        }
        if (theory && options.includes('--opt-mode=optN')) {
            options.push('--probe-objective');      // without solving, if it needs what is done below
        }
        if (theory !== 'lpx' && options.includes(IMPROVE)) {
            options.splice(options.indexOf(IMPROVE), 1);    // the others do it anyway
        }
        let instance: ClingoModule;
        try {
            instance = await (theory ? load_theory(theory) : clingo);
        } catch (exception) {
            return error(theory ? `Cannot load ${THEORIES[theory].solver}, for ${THEORIES[theory].what} (${exception}). Check your connection.` : `${exception}`);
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
            if (theory) {
                delete with_theories[theory];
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
            if (theory) {
                for (const witness of (result as ClingoResult).Call.flatMap(({ Witnesses }) => Witnesses ?? [])) {
                    if (!witness.Value) continue;
                    // a value can be already in the input, from an operation above
                    witness.Value = [...new Set(witness.Value as string[])];
                    const cost = theory === 'lpx' ? take_exact_cost(witness.Value) : undefined;
                    if (cost) exact_costs.set(witness, cost.exact);
                    if (cost && !cost.is_bounded && !Warnings.includes(no_best_value(program))) Warnings.push(no_best_value(program));
                    const costs = cost ? [cost.cost] : take_cost(witness.Value);
                    if (costs) witness.Costs = result.Models.Costs = costs;
                }
                if (theory !== 'dl' && result.Call.length > 1) in_steps.add(Warnings);
                if (theory === 'dl' && result.Call.length > 1 && result.Models.Costs) {
                    // clingo-dl improves a model by other calls, and the last one has none
                    const Witnesses = (result as ClingoResult).Call.flatMap(call => call.Witnesses ?? []);
                    result.Call = [{ Witnesses }];
                    result.Result = 'SATISFIABLE';
                    result.Models.Number = Math.max(result.Models.Number, Witnesses.length);
                }
            }
            return { ...result, Warnings };
        } catch (exception) {
            return error(`Cannot read the output of clingo (${exception})`);
        }
    };

    /**
     * clingo knows the objective of a theory (&minimize, &maximize) only if clingcon translates it, that is, if its variables have few
     * values. Otherwise each model that the solver finds is better than the previous one, whatever --opt-mode says. Here the
     * best cost is found first, and then the models with that cost, or their consequences.
     */
    return async (program, models = 1, options = []) => {
        const is_result = (result: object): result is ClingoResult => 'Call' in result;
        const warns = (result: object, text: string) => is_result(result) ? result.Warnings.some(warning => warning.includes(text)) :
            'Error' in result && `${result.Error}`.includes(text);
        const witnesses_of = (result: ClingoResult) => result.Call.flatMap(({ Witnesses }) => Witnesses ?? []);

        const result = await run_once(program, models, options);
        if (warns(result, 'the program mixes &minimize with #minimize')) {
            return run_once(program, models, [...options, '--weak-in-objective']);
        }
        if (!warns(result, 'opt-mode is ignored')) {
            return result;
        }
        const others = options.filter(option => option !== '--opt-mode=optN').concat('--weak-in-objective');
        const search = others.filter(option => option !== '--quiet=1' && !option.startsWith('--enum-mode=')).concat('--quiet=1', IMPROVE);
        const best = await run_once(program, 0, search);
        if (!is_result(best)) {
            return best;
        }
        const witness = witnesses_of(best).findLast(({ Value }) => Value !== undefined);
        const Costs = witness?.Costs;
        if (!witness || !Costs) {
            return { ...best, Call: [{}], Result: 'UNSATISFIABLE', Models: { More: 'no', Number: 0 } };
        }
        const exact = exact_costs.get(witness) ?? Costs.join(',');
        if (exact.includes('e')) {
            return { Result: 'ERROR', Error: 'The objective has no best value: it can be as close as you want to a limit given by < or >, or by a constraint that is false. Use <= or >=.' };
        }
        if (models === 1 && !others.some(option => option.startsWith('--enum-mode='))) {
            return { ...best, Call: [{ Witnesses: [witness] }], Result: 'OPTIMUM FOUND', Models: { More: 'no', Number: 1, Optimal: 1, Costs } };
        }
        if (in_steps.has(best.Warnings)) {
            // the objective can be another one at each step: with a limit on it, the steps could go on forever
            return { Result: 'ERROR', Error: 'Only one best model can be found if &minimize or &maximize are in a program that is solved in more steps (incremental): ask for 1 model.' };
        }
        const all = await run_once(program, models, [...others, `--fix-costs=${exact}`]);
        if (!is_result(all)) {
            return all;
        }
        for (const other of witnesses_of(all)) other.Costs = Costs;
        return { ...all, Models: { ...all.Models, Optimal: all.Models.Number, Costs } };
    };
}
