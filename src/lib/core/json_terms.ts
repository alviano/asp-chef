/*
 * The answers of a JSONPath query as terms of ASP.
 */
import { JSONPath } from 'jsonpath-plus';
import { number2term } from '$lib/core/decimals';

/** A text in a string of ASP. */
export function quote(text: string): string {
    return `"${text.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replace(/\r\n?|\n/g, '\\n')}"`;
}

/** A JSON value as an argument: arrays give an argument for each element, objects a function for each key. */
export function json2term(value: unknown): string {
    if (typeof value === 'string') {
        return quote(value);
    } else if (typeof value === 'number') {
        return number2term(value);
    } else if (Array.isArray(value)) {
        return value.map(json2term).join(',');
    } else if (typeof value === 'object' && value !== null) {
        return Object.entries(value).map(([key, element]) => `${key}(${json2term(element)})`).join(',');
    }
    return String(value);       // true, false, null
}

/** A fact of `predicate` for each answer of the query. */
export function json_path_facts(query: string, json: object, predicate: string): string {
    return (JSONPath({ path: query, json }) as unknown[]).map(answer => `${predicate}(${json2term(answer)}).`).join('\n');
}
