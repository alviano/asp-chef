/*
 * Atoms and models, and their parser: no Svelte, no DOM, no web workers (operation logic and Node can import this).
 */
import { default as peg } from 'pegjs';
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

const GRAMMAR = `
$
= atom
/ '-' the_atom:atom { const res = { strongly_negated: true, ...the_atom }; res.str = '-' + res.str; return res; }
/ term

atom
= pred:string_id args:(space? "(" space? t:terms space? ")" space? { return t; })? { return { predicate : pred, terms : args !== null ? args : [], str : args !== null ? pred + '(' + args.map(term => term.str).join(',') + ')' : pred }; }

terms
= start_terms:(the_term:term space? "," space? { return the_term; })* last_term:term { start_terms.push(last_term); return start_terms; }

term
= functor:string_id args:(space? "(" space? t:terms space? ")" space? { return t; })? { return { functor : functor, terms : args !== null ? args : [], str : args !== null ? functor + '(' + args.map(term => term.str).join(',') + ')' : functor }; }
/ functor:string_id { return { functor : functor, str : functor }; }
/ the_string:quoted_string { return { string : the_string, str : '"' + the_string + '"' }; }
/ the_number:number { return { number : the_number, str : '' + the_number }; }
/ "(" space? args:terms space? ")" { return { functor : '', terms : args, str : '(' + args.map(term => term.str).join(',') + ')' }; }
/ "(" space? the_term:term space? "," space? ")" { return { functor : '', terms : [the_term], str : '(' + the_term.str + ',)' }; }
/ "(" space? "," space? ")" { return { functor : '', terms : [], str : '()' }; }
/ "(" space? ")" { return { functor : '', terms : [], str : '()' }; }

string_id
= prefix:[_']* head:[a-z] tail:[A-Za-z0-9'_]* { return prefix.join("") + head + tail.join(""); }

quoted_string
= '"' str:('\\\\"' / [^"${consts.SYMBOLS.MODELS_SEPARATOR}])* '"' { return str.join(""); }

number
= str:[0-9]+ { return parseInt(str.join("")); }
/ '-' str:[0-9]+ { return -parseInt(str.join("")); }

space
= [ \\t\\n]+
`;
const PARSER = peg.generate(GRAMMAR);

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
