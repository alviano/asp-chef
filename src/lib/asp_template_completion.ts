// Suggestions for the templates of dumbo-asp and for the constraints of theories, in the editors of ASP programs: the names that
// have a meaning for the engine (clingo6/templates.cc), the templates, and the predicates to connect.
import {type Theory, THEORIES} from "$lib/core/theories";
import {type TemplatePredicate} from "$lib/core/templates";
import {type Completion, snippet, startCompletion} from "@codemirror/autocomplete";
import type {EditorView} from "@codemirror/view";

/** What an application of a template can connect. */
export interface Template {
    documentation: string;
    predicates: TemplatePredicate[];
}

/** `__apply_template__(template, (its predicate, yours), ...)`: `pairs` by the first one, `link` or `link/2`. */
export interface Application {
    template: string;
    pairs: Map<string, string>;
}

interface Token {
    text: string;
    from: number;
    to: number;
    kind: string | null;
}

export const APPLY = '__apply_template__';
const TEMPLATE = '__template__', END = '__end__';

/** Not predicates of the program, also if they are written there. */
const SPECIAL = new Set([APPLY, TEMPLATE, END, '__theory__', '__doc__', '__input__', '__output__', '__variable__', '__shared_costs__',
    '__static_id__', '__topic__', '__test__', '__end_test__', '__example__', '__end_example__', '__clingo_option__']);

/** `__input__`, `__output__` are also atoms of MiniZinc: `models` are those that arrive, where nothing is of a template. */
export const is_special = (name: string, in_template: boolean) => SPECIAL.has(name) && (in_template || !/^__(in|out)put__$/.test(name));

const code_of = (rule: Token[]) => rule.map(({text}) => text).join('');

/** The application of a template in a rule, also if it is not complete. */
export function application_of(rule: Token[]): Application | undefined {
    const match = /^__apply_template__\("([^"]*)"(.*)$/s.exec(code_of(rule));
    if (!match) {
        return undefined;
    }
    const pairs = [...match[2].matchAll(/\(([\w']+)(?:\((\d+)\))?,([\w']+)\)/g)];
    return {template: match[1], pairs: new Map(pairs.map(([, name, arity, yours]) => [arity ? `${name}/${arity}` : name, yours]))};
}

/** The templates that the program defines, by their name; `predicates_of` reads those of its rules. `open`: at the end, one has no `__end__`. */
export function templates_in(rules: Token[][], predicates_of: (from: number, to: number) => {name: string, arity: number}[]) {
    const templates = new Map<string, Template>();
    let current: {name: string, from: number, declared: TemplatePredicate[], documentation: string[]} | undefined;
    for (const rule of rules) {
        const code = rule[0]?.text.startsWith('__') ? code_of(rule) : '';
        const start = /^__template__\("([^"]*)"\)/.exec(code);
        if (start) {
            current = {name: start[1], from: rule.at(-1)!.to, declared: [], documentation: []};
        } else if (current && rule[0]?.text === END) {
            const {from, declared, documentation} = current;
            const others = predicates_of(from, rule[0].from).filter(({name, arity}) => !name.startsWith('__') &&
                !declared.some(known => known.name === name && known.arity === arity));
            templates.set(current.name, {documentation: documentation.join('\n'),
                predicates: [...declared, ...others.map(({name, arity}): TemplatePredicate => ({name, arity, kind: 'other', description: ''}))]});
            current = undefined;
        } else if (current && rule[0]?.text === '__doc__') {
            current.documentation.push(...rule.filter(({kind}) => kind === 'string').map(({text}) => text.slice(1, -1)));
        } else if (current) {
            const declared = declaration_of(rule);
            if (declared) {
                current.declared.push(declared);
            }
        }
    }
    return {templates, open: current !== undefined};
}

/** `__input__(link(From,To), "description")` or `__input__(link, 2, "description")`. */
function declaration_of(rule: Token[]): TemplatePredicate | undefined {
    const match = /^__(input|output|variable)__\(([a-z][\w']*)(?:,(\d+)|\(([^()]*)\))/.exec(code_of(rule));
    if (!match) {
        return undefined;
    }
    const [, kind, name, arity, terms] = match, last = rule.findLast(({text}) => /^\w/.test(text))?.text;
    return {name, arity: arity ? Number(arity) : terms.split(',').length, kind: kind as TemplatePredicate['kind'], optional: last === 'optional',
        description: rule.find(({kind}) => kind === 'string')?.text.slice(1, -1) ?? ''};
}

const connected = ({pairs}: Application, {name, arity}: TemplatePredicate) => pairs.get(`${name}/${arity}`) ?? pairs.get(name);

/** The predicates of the program that an application reads or defines. */
export function predicates_of_application(application: Application, template: Template | undefined): {name: string, arity: number}[] {
    return (template?.predicates ?? []).filter(({kind}) => kind !== 'variable').flatMap(predicate => {
        const name = connected(application, predicate) ?? (predicate.optional ? undefined : predicate.name);
        return name ? [{name, arity: predicate.arity}] : [];
    });
}

/** Writes a snippet, and shows what can be in its first field. */
const and_ask = (text: string) => (view: EditorView, completion: Completion, from: number, to: number) => {
    snippet(text)(view, completion, from, to);
    startCompletion(view);
};

/** The names with a meaning, where a rule starts. */
export function special_names(word: string, in_template: boolean, followed: boolean): Completion[] {
    const all: [name: string, text: string | ReturnType<typeof and_ask>, info: string][] = [
        [APPLY, and_ask(`${APPLY}("\${1}").\${2}`), 'Adds the rules of a template, for your predicates.'],
        ['__theory__', and_ask('__theory__(${1}).${2}'), 'The solver for the constraints of the program, as &sum{ x } <= 3.'],
        ...in_template ? [
            [END, `${END}.`, 'The end of the template.'],
            ['__doc__', '__doc__("${1}").${2}', 'What the template does.'],
            ['__input__', '__input__(${1:name}, ${2:1}, "${3:description}").${4}', 'A predicate that the template reads, and its arity.'],
            ['__output__', '__output__(${1:name}, ${2:1}, "${3:description}").${4}', 'A predicate that the template defines, and its arity.'],
            ['__variable__', '__variable__(${1:name}, ${2:1}, "${3:description}").${4}', 'A variable of the constraints of a theory, and its arity.'],
            ['__shared_costs__', '__shared_costs__.', 'Equal costs of different applications count once.'],
        ] as [string, string, string][] : [
            [TEMPLATE, `${TEMPLATE}("\${1:name}").\n\${2}\n${END}.`, 'Defines a template: its rules are up to __end__.'],
        ] as [string, string, string][],
    ];
    // without _, only if it is clear: these names would be among those of most words
    return all.filter(([name]) => word === '' || word[0] === '_' || (word.length > 2 && name.includes(`_${word}`))).map(([label, text, info]) => ({
        label, type: 'keyword', info, boost: 1, apply: followed ? undefined : typeof text === 'string' ? snippet(text) : text,
    }));
}

/** The templates, for the string at `token` in an application, with the cursor there. */
export function template_names(text: string, token: Token, cursor: number, own: Map<string, Template>, core: Map<string, Template>): Completion[] {
    const closed = token.text.length > 1 && token.text.endsWith('"');
    const end = closed ? token.to : cursor, rest = text.slice(end);
    const connect = !/^\s*,/.test(rest);        // there is nothing to connect yet
    const to = connect ? end + /^(?:\s*\)(?:\s*\.)?)?/.exec(rest)![0].length : closed ? end - 1 : end;

    function completion(label: string, {documentation, predicates}: Template, boost: number): Completion {
        const needed = predicates.filter(({kind, optional}) => kind !== 'variable' && !optional);
        const twice = (name: string) => needed.filter(other => other.name === name).length > 1;
        const pairs = needed.map(({name, arity}, index) => `(${name}${twice(name) ? `(${arity})` : ''}, \${${index + 1}:${name}})`);
        const separator = pairs.length > 3 ? ',\n    ' : ', ';
        const written = connect ? `${[`${label}"`, ...pairs].join(separator)}).\${${pairs.length + 1}}` : label;
        return {label, type: 'text', boost, info: [documentation, predicates.map(({name, arity}) => `${name}/${arity}`).join(', ')].filter(Boolean).join('\n\n'),
            apply: (view, completion, from) => snippet(written)(view, completion, from, to)};
    }
    return [...Array.from(own, ([name, template]) => completion(name, template, 1)),
        ...Array.from(core, ([name, template]) => completion(name, template, 0)).filter(({label}) => !own.has(label))];
}

/**
 * The names in the pairs of an application, or in `__theory__`; undefined if the cursor is not there. `before` are the tokens of the
 * rule before the word, `rule` all of them.
 */
export function names_in_arguments(before: Token[], rule: Token[], followed_by: string, predicates: {name: string, arity: number}[],
                                   template_of: (name: string) => Template | undefined): Completion[] | undefined {
    const open: number[] = [];
    before.forEach(({text}, index) => text === '(' ? open.push(index) : text === ')' && open.pop());
    const last = before.at(-1)?.text;
    if (before[0]?.text === '__theory__' && open.length === 1) {
        return last !== '(' ? [] : (Object.keys(THEORIES) as Theory[]).map(label => ({label, type: 'constant', detail: ` ${THEORIES[label].solver}`, info: THEORIES[label].what}));
    }
    if (before[0]?.text !== APPLY || open.length === 0) {
        return undefined;
    }
    const pair = before.slice(open[1] + 1);
    const application = application_of(rule);
    if (open.length !== 2 || !application) {
        return [];
    }
    const template = template_of(application.template);
    if (last === '(') {
        const add_comma = !/^\s*,/.test(followed_by);
        return (template?.predicates ?? []).filter(predicate => connected(application, predicate) === undefined).map(({name, arity, description}) => ({
            label: name, type: 'function', detail: `/${arity}`, info: description || undefined, apply: add_comma ? and_ask(`${name}, `) : undefined,
        }));
    }
    if (last !== ',') {
        return [];
    }
    const arities = template?.predicates.filter(({name}) => name === pair[0].text).map(({arity}) => arity) ?? [];
    const names = new Map<string, number[]>();
    predicates.forEach(({name, arity}) => names.set(name, [...names.get(name) ?? [], arity]));
    return Array.from(names, ([label, own]) => ({label, type: 'function', detail: own.map(arity => `/${arity}`).join(' '),
        boost: own.some(arity => arities.includes(arity)) ? 2 : 0}));
}

/** The constraints of theories, after `&`. */
export function theory_atoms(followed: boolean): Completion[] {
    const all: [name: string, text: string, info: string][] = [
        ['&diff', '&diff{ ${1:x} - ${2:y} } <= ${3:0}${4}', 'The difference of two variables, as times. With clingo-dl.'],
        ['&sum', '&sum{ ${1:x}; ${2:y} } <= ${3:0}${4}', 'A sum of variables, also as 2*x. With clingcon (integers), or clingo-lpx if there is __theory__(lpx).'],
        ['&dom', '&dom{ ${1:0..10} } = ${2:x}${3}', 'The possible values of a variable.'],
        ['&minimize', '&minimize{ ${1:x} }${2}', 'The models with the smallest value.'],
        ['&maximize', '&maximize{ ${1:x} }${2}', 'The models with the largest value.'],
        ['&distinct', '&distinct{ ${1:x}; ${2:y} }${3}', 'All the values are different. With clingcon.'],
        ['&disjoint', '&disjoint{ ${1:x}@${2:1}; ${3:y}@${4:1} }${5}', 'Intervals, as start@duration, that do not overlap. With clingcon.'],
        ['&show', '&show{ ${1:x} }${2}', 'The variables whose values are in the models.'],
        ['&int', '&int{ ${1:x} }${2}', 'Variables with integer values. With clingo-lpx.'],
    ];
    return all.map(([label, text, info]) => ({label, type: 'keyword', info, apply: followed ? undefined : snippet(text)}));
}
