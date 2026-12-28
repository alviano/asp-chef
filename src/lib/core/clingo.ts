// Calls to clingo used by the operations, on top of a function that runs clingo (in a web worker, on a remote
// server, or in Node). Moved from utils.ts: the code is unchanged.
import { ClingoFailure, warnings_of } from '$lib/core/clingo_errors';
import { lua_lib, with_lua_library } from '$lib/core/helpers';
import type { Clingo } from '$lib/core/operation';
import { DESCRIBE_TEMPLATES, EXPAND_TEMPLATES, type TemplateDescription } from '$lib/core/templates';

/** The JSON output of clingo (`--outf=2`), as given by clingo in the browser, or by a remote server. */
export type ClingoOutput = any;

/** Run clingo on `program`, computing `number` models (0 for all), with additional command-line options. */
export type ClingoRun = (program: string, number?: number, options?: string[]) => Promise<ClingoOutput>;

/**
 * The output without the witnesses that are only bounds of the cost (clingo 5.7+, with some optimization strategies), and with
 * one call: programs solved step by step have a call for each step, and the answer is that of the last step with models.
 */
function only_models(result: ClingoOutput): ClingoOutput {
    for (const call of result.Call ?? []) {
        call.Witnesses = call.Witnesses?.filter((witness) => witness.Value !== undefined);
    }
    if (result.Call?.length > 1) {
        const with_models = result.Call.filter((call) => call.Witnesses?.length > 0);
        result.Call = [with_models.at(-1) ?? {}];
        if (with_models.length > 1) {       // only with #const imin: clingo counts those of all the steps
            const { Witnesses } = result.Call[0];
            result.Models.Number = Witnesses.length;
            if (result.Models.Optimal !== undefined) {
                const cost = JSON.stringify(Witnesses.at(-1).Costs);
                result.Models.Optimal = Math.min(result.Models.Optimal, Witnesses.filter((witness) => JSON.stringify(witness.Costs) === cost).length);
            }
        }
    }
    return result;
}

/**
 * Consequences are those of the optimal models, if the program has costs (by default clingo 6 ignores the costs, and
 * clingo 5 gives one optimal model). Only the last answer matters: the others can be many and large.
 */
const consequences = (mode: 'cautious' | 'brave') => [`--enum-mode=${mode}`, '--opt-mode=optN', '--quiet=1'];

export class ClingoCalls implements Clingo {
    private run: ClingoRun;

    /** `warn` is given the warnings of each run, if there are any. */
    constructor(run: ClingoRun, warn?: (warnings: ClingoFailure[]) => void) {
        this.run = async (program, ...args) => {
            const result = only_models(await run(program, ...args));
            const warnings = warn && result.Result !== 'ERROR' ? warnings_of(result.Warnings ?? [], program) : [];
            if (warnings.length > 0) {
                warn(warnings);
            }
            return result;
        };
    }

    async search_model(program: string) {
        program = with_lua_library(program);
        const result = await this.run(program);
        if (result.Result === 'ERROR') {
            throw new ClingoFailure(result.Error, program);
        } else if (result.Models.Number === 0) {
            throw new Error('NO MODEL: the constraints cannot be all satisfied');
        } else {
            return result.Call[0].Witnesses[0].Value;
        }
    }

    async search_models(
        program: string,
        number: number,
        raises: boolean,
        include_lua_chef_lib = false
    ) {
        if (include_lua_chef_lib) {
            program = `${lua_lib()}\n${program}`;
        }
        program = with_lua_library(program);
        const result = await this.run(program, number);
        if (result.Result === 'ERROR') {
            throw new ClingoFailure(result.Error, program);
        } else if (raises && result.Models.Number !== number) {
            throw new Error(`Expecting ${number} models, found ${result.Models.Number}`);
        } else if (result.Call[0].Witnesses) {
            return result.Call[0].Witnesses.map((witness) => witness.Value);
        } else {
            return [];
        }
    }

    async search_optimal_models(
        program: string,
        number: number,
        raises: boolean,
        cost_predicate = ''
    ) {
        program = with_lua_library(program);
        const result = await this.run(program, number, ['--opt-mode=optN']);
        if (result.Result === 'ERROR') {
            throw new ClingoFailure(result.Error, program);
        }
        const actual_number =
            result.Models.Optimal !== undefined ? result.Models.Optimal : result.Models.Number;
        if (raises) {
            if (actual_number !== number) {
                throw new Error(`Expecting ${number} optimal models, found ${actual_number}`);
            }
        }
        const witnesses = result.Call[0].Witnesses ?? [];   // none if there are no models
        const res = witnesses.slice(witnesses.length - actual_number).map((witness) => witness.Value);
        if (number !== 0) {
            while (res.length > number) {
                res.shift();
            }
        }
        if (cost_predicate && result.Models.Costs) {
            const costs = result.Models.Costs.join(',');
            const end = result.Models.Costs.length <= 1 ? ',' : '';
            const cost_atom = `${cost_predicate}((${costs}${end}))`;
            res.forEach((model) => model.push(cost_atom));
        }
        return res;
    }

    async cautious_consequences(program: string) {
        program = with_lua_library(program);
        const result = await this.run(program, 0, consequences('cautious'));
        if (result.Result === 'ERROR') {
            throw new ClingoFailure(result.Error, program);
        } else if (result.Result === 'UNSATISFIABLE') {
            throw new Error('NO MODEL: the constraints cannot be all satisfied');
        } else {
            return result.Call[0].Witnesses[result.Call[0].Witnesses.length - 1].Value;
        }
    }

    async brave_consequences(program: string) {
        program = with_lua_library(program);
        const result = await this.run(program, 0, consequences('brave'));
        if (result.Result === 'ERROR') {
            throw new ClingoFailure(result.Error, program);
        } else if (result.Result === 'UNSATISFIABLE') {
            throw new Error('NO MODEL: the constraints cannot be all satisfied');
        } else {
            return result.Call[0].Witnesses[result.Call[0].Witnesses.length - 1].Value;
        }
    }

    /** The program with the rules of the templates of dumbo-asp that it applies. */
    async expand_templates(program: string): Promise<string> {
        const result = await this.run(program, 0, [EXPAND_TEMPLATES]);
        if (result.Result === 'ERROR') {
            throw new ClingoFailure(result.Error, program);
        }
        return result.atoms.join('\n');
    }

    /** The templates of dumbo-asp that the program defines. */
    async describe_templates(program: string): Promise<TemplateDescription[]> {
        const result = await this.run(program, 0, [DESCRIBE_TEMPLATES]);
        if (result.Result === 'ERROR') {
            throw new ClingoFailure(result.Error, program);
        }
        return result.atoms.map(line => JSON.parse(line));
    }

    async reify_program(program: string) {
        program = with_lua_library(program);
        const result = await this.run(program, 1, ['--output=reify']);
        if (result.Result === 'ERROR') {
            throw new ClingoFailure(result.Error, program);
        } else {
            return result.atoms.map((atom) => atom.slice(0, -1));
        }
    }
}
