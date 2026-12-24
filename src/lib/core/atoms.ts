/*
 * Atoms and models, and their parser: no Svelte, no DOM, no web workers (operation logic and Node can import this).
 */
import PARSER from './atoms.pegjs';  // the grammar, compiled at build time
import { consts } from '$lib/consts';
import { Base64 } from 'js-base64';
import type { Clingo } from '$lib/core/operation';

/**
 * An atom (or term) as produced by the parser.
 * Atoms carry `predicate`, terms carry `functor`/`string`/`number`; code may move between the two.
 */
export interface Atom {
    str: string;
    predicate?: string;
    functor?: string;
    terms?: Atom[];
    string?: string;
    number?: number;
    strongly_negated?: boolean;
}

export type Model = Atom[];

export function parse_atom(atom: string): Atom {
    return PARSER.parse(atom);
}

export function parse_atoms(atoms: string[]): Model {
    return atoms.map(atom => parse_atom(atom));
}

export function is_valid_predicate(pred: string): boolean {
    try {
        const parsed = PARSER.parse(pred);
        return parsed.predicate === parsed.str;
    } catch {
        return false;
    }
}

export function rename_predicate(atom: Atom, predicate: string): Atom {
    return parse_atom(atom.str.replace(atom.predicate, predicate));
}

/**
 * The error in a model, as a model (undefined if there is none). An ingredient that fails gives a model with the
 * message, not parsed: the next ingredients that run clingo pass it along, as it is not a program.
 */
export function error_of(model: Model): Model | undefined {
    const error = model.find(atom => ['predicate', 'functor', 'terms', 'string', 'number'].every(key => atom[key] === undefined));
    return error && [error];
}

/** The sorted predicates of the given models (`CONSTANTS` for terms that are not atoms). */
export function predicates(models: Model[]): string[] {
    const res = new Set<string>();
    models.forEach(model => {
        model.forEach(atom => {
            res.add(atom.predicate || 'CONSTANTS');
        });
    });
    return Array.from(res).sort();
}

/**
 * Models from text: models separated by the models separator, each one a program whose answer set is the model
 * (e.g., facts); with `encode`, a single model with the text Base64-encoded in `__base64__`.
 */
export async function process_input(clingo: Clingo, input: string, encode: boolean): Promise<Model[]> {
    if (encode) {
        return [[parse_atom(`__base64__("${Base64.encode(input)}")`)]];
    }
    const res = [];
    for (const part of input.split(consts.SYMBOLS.MODELS_SEPARATOR)) {
        res.push(parse_atoms(await clingo.search_model(part)));
    }
    return res;
}
