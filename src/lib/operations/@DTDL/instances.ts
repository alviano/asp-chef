// The data of @DTDL/Instances: configuration read from the input, facts for the rules, and program of the rules
import type { Model } from '$lib/core/atoms';
import { lua_lib } from '$lib/core/helpers';
import { DTDL } from './dtdl';

/** The configuration given by the facts of @DTDL/Config. */
export function read_config(input: Model[] | null | undefined, predicate: string) {
    const config = { endpoint: '', api_version: '2023-10-31', model_filter: '' };
    for (const part of input ?? []) {
        for (const atom of part) {
            if (atom.predicate !== predicate || !atom.terms || atom.terms.length < 2) continue;
            const key = atom.terms[0].functor;
            const value = atom.terms[1].string;
            if (value !== undefined && Object.hasOwn(config, key)) config[key] = value;
        }
    }
    return config;
}

export function is_scalar(value: unknown) {
    return ['string', 'number', 'boolean'].includes(typeof value);
}

/** A scalar as an ASP term: numbers that are not integers of clingo (32 bits) are real("..."), read by @expr and @exprf. */
export function scalar_to_term(value: unknown) {
    if (typeof value === 'number' && (value | 0) !== value) {
        return `real("${value}")`;
    }
    return typeof value === 'string' ? `"${DTDL.escapeString(value)}"` : String(value);
}

/** The program of the rules on the facts of twins, with the Lua functions of @expr and @exprf if there are @-terms. */
export function rules_program(facts: string, rules: string) {
    return [...(rules.includes('@') ? [lua_lib()] : []), facts, rules].join('\n');
}

/** Whether rules may compare decimals without @expr: V > 25 is true for every real("..."), as terms are compared. */
export function ignores_decimals(facts: string, rules: string) {
    return rules.trim() !== '' && /, real\("[^"]*"\)\)\.$/m.test(facts) && !rules.includes('@expr');
}

/** The ASP facts of twins and relationships. */
export function twins_to_facts(twins: Record<string, any>[], relationships: Record<string, any>[], prefix: string) {
    const str = (value: unknown) => `"${DTDL.escapeString(String(value))}"`;
    const lines: string[] = [];
    for (const twin of twins) {
        const id = str(twin['$dtId']);
        lines.push(`${prefix}instance(${id}, ${str(twin['$metadata']?.['$model'] || '')}).`);
        for (const [key, value] of Object.entries(twin)) {
            if (key.startsWith('$') || !is_scalar(value)) continue;
            lines.push(`${prefix}property_value(${id}, ${str(key)}, ${scalar_to_term(value)}).`);
        }
    }
    for (const relationship of relationships) {
        const [source, name, target] = ['$sourceId', '$relationshipName', '$targetId'].map(key => relationship[key] || '');
        if (source && name && target) {
            lines.push(`${prefix}relationship(${str(source)}, ${str(name)}, ${str(target)}).`);
        }
    }
    return lines.join('\n');
}
