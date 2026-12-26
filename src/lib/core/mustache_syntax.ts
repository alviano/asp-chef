// The syntax of Mustache queries: from a text to its nodes, and from the code of a query to a program of ASP.
import type { Model } from '$lib/core/atoms';
import MUSTACHE_PARSER from './mustache.pegjs';  // the grammar, compiled at build time

export interface Text { type: 'Text', value: string }
interface Variable { type: 'Variable', term: string, format: string }
/** `{{"..."}}` */
interface MultilineString { type: 'MultilineString', value: string }
/** `{{f"..."}}` */
export interface FString { type: 'FString', parts: (Text | Variable)[] }
/** The code of a query. */
type Code = (Text | MultilineString | FString)[];

/** What is replaced by the answer of clingo. */
export type Query =
    | { type: 'Query' | 'PersistentTerms' | 'PersistentProgram', code: Code }
    | { type: 'Expression', terms: Code, body: Code };
export type Node = Text | MultilineString | FString | Query | { type: 'Reset' };

/** The nodes of a text, with their position (it throws the errors of the parser, with `location`). */
export function parse_mustache(text: string): (Node & { offset: number })[] {
    return MUSTACHE_PARSER.parse(text);
}

function escape(text: string): string {
    return text.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n');
}

export function string_to_asp({ value }: MultilineString): string {
    return `"${escape(value)}"`;
}

function fstring_to_asp({ parts }: FString): string {
    // %% was the only way to write %, and still is one
    const format = parts.map(part => part.type === 'Text' ? escape(part.value).replace(/%%?/g, '%%') : part.format);
    const terms = parts.flatMap(part => part.type === 'Variable' ? [`, ${part.term}`] : []);
    return `@string_format("${format.join('')}"${terms.join('')})`;
}

function code_to_asp(code: Code): string {
    return code.map(part => {
        switch (part.type) {
            case 'Text': return part.value;
            case 'MultilineString': return string_to_asp(part);
            case 'FString': return fstring_to_asp(part);
        }
    }).join('').trim();
}

/** The rules of a query. */
export function rules_of(query: Query): string {
    if (query.type === 'Expression') {
        const terms = code_to_asp(query.terms);
        return query.body.length > 0 ? `#show ${terms} : ${code_to_asp(query.body)}.` : `#show ${terms}.`;
    }
    const code = code_to_asp(query.code);
    // {{* ... }} without directives was the same of {{+ ... }}
    const is_terms = query.type === 'PersistentTerms' || (query.type === 'PersistentProgram' && !code.includes('#show'));
    return is_terms ? `#show ${code}.` : code;
}

// Only the queries written in the template are run: {{ and }} in the data are hidden from the next stages, by a character
// that is not used by texts (a noncharacter of Unicode), and shown again at the end.
const HIDDEN = '\uFDD0';

/** Some data: its {{ and }} are not the ones of a query. */
export function hide_queries(data: string): string {
    return data.replace(/\{(?=\{)|\}(?=\})/g, brace => brace + HIDDEN);
}

export function show_queries(text: string): string {
    return text.replaceAll(HIDDEN, '');
}

/** The program that answers a query on the atoms of a model. */
export function program_of(model: Model, query: Query): string {
    const facts = model.map(atom => atom.predicate || atom.functor ? `${atom.str}.` : `__const__(${atom.str}).`);
    return `${facts.join('\n')}\n#show.\n${rules_of(query)}\n`;
}
