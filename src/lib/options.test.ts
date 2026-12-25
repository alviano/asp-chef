import {expect, test} from "vitest";
import {get_defaults, Option} from "$lib/core/operation";
import {type Field, is_changed, shown_value, summary_of} from "$lib/options";

const defaults = {
    number: Option(1, "Number of models", "number"),
    raises: Option(true, "Whether to report errors", "boolean"),
    hide_search: Option(false, "Whether to hide the search bar", "boolean"),
    predicate: Option('__base64__', "Predicate", "predicate_name"),
};
const number: Field = {key: 'number', label: 'Models to find', min: 0};
const raises: Field = {key: 'raises', label: 'Error if fewer models'};
const search: Field = {key: 'hide_search', label: 'Search bar', inverted: true};
const predicate: Field = {key: 'predicate', label: 'Predicate'};

test("usual values are not changed, also as text or missing (old links)", () => {
    for (const options of [get_defaults(defaults), {number: '1'}, {}]) {
        expect([number, raises, search, predicate].filter(field => is_changed(field, options, defaults))).toEqual([]);
    }
});

test("missing options are shown with their usual value", () => {
    expect(shown_value(raises, {}, defaults)).toBe(true);
    expect(shown_value(search, {}, defaults)).toBe(true);
    expect(shown_value(predicate, {}, defaults)).toBe('__base64__');
});

test("changed options in a few words", () => {
    const options = {number: 3, raises: false, hide_search: true, predicate: ''};
    expect([number, raises, search, predicate].map(field => summary_of(field, options, defaults))).toEqual([
        'Models to find: 3', 'No error if fewer models', 'No search bar', 'Predicate: empty',
    ]);
    expect(summary_of(predicate, {predicate: 'p'.repeat(50)}, defaults)).toBe(`Predicate: ${'p'.repeat(29)}…`);
});
