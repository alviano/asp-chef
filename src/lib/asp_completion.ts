// Suggestions in the editors of ASP programs: the predicates, constants and @-functions that reach the ingredient, the
// names of the program itself, the variables of the rule, the directives of clingo, and the templates (asp_template_completion.ts).
import {asp_parser} from "$lib/asp_language";
import {
    type Application, application_of, APPLY, is_special, names_in_arguments, predicates_of_application, special_names, type Template, template_names,
    templates_in, theory_atoms,
} from "$lib/asp_template_completion";
import {type Atom, decode_content, type Model} from "$lib/core/atoms";
import {lua_lib} from "$lib/core/helpers";
import {core_interfaces} from "$lib/core/templates";
import {type Completion, type CompletionContext, type CompletionResult, type CompletionSource, snippet} from "@codemirror/autocomplete";
import {StringStream} from "@codemirror/language";
import {EditorState, type Extension} from "@codemirror/state";

/** What an editor knows of its program, asked when suggestions are needed. */
export interface CompletionData {
    /** The models that reach the ingredient. */
    models?: Model[];
    /** The predicate of the encoded programs that the ingredient decodes. */
    decode?: string;
    /** Each line has the arguments of an atom, as in Extensional Relation. */
    terms?: boolean;
}

interface Name {
    name: string;
    arity: number;
    /** An atom with this name, to see the order of its arguments. */
    example?: string;
}

/** By `name/arity`. */
interface Names {
    predicates: Map<string, Name>;
    terms: Map<string, Name>;
    functions: Set<string>;     // without @
    templates: Map<string, Template>;
    applications: Application[];
}

interface Token {
    text: string;
    from: number;
    to: number;
    kind: string | null;
    rule: number;
    script: boolean;
    term: boolean;              // where a name is a constant or a function, not a predicate
}

const MAX_TERMS = 1000;         // constants of the input: more of them are not useful, and slow
const MAX_DECODED = 200_000;    // characters of an encoded program
const MAX_EXAMPLE = 100;
const MIN_LENGTH = 2;           // of what is typed, before suggestions are shown without asking for them

const STATEMENTS = ['#show', '#minimize', '#maximize', '#const', '#external', '#defined', '#project', '#heuristic', '#edge', '#program', '#script'];
const AGGREGATES = ['#count', '#sum', '#sum+', '#min', '#max'];
const CONSTANTS = ['#true', '#false', '#inf', '#sup'];
const WITH_SIGNATURES = ['#show', '#defined', '#project'];

const is_name = (text: string) => /^[_']*[a-z]/.test(text) && text !== 'not';

const no_names = (): Names => ({predicates: new Map(), terms: new Map(), functions: new Set(), templates: new Map(), applications: []});

function add(names: Map<string, Name>, name: string, arity: number, example?: string) {
    const key = `${name}/${arity}`;
    if (!names.has(key)) {
        names.set(key, {name, arity, example});
    }
}

/** The tokens of a program and its names, without the one that is being typed (it ends after the cursor, or there). */
export function scan(text: string, {terms = false, cursor = -1} = {}): {tokens: Token[], names: Names, in_template: boolean} {
    const state = asp_parser.startState(), tokens: Token[] = [], names = no_names();
    let open: {name?: string, term: boolean, arguments: number, pool: boolean}[] = [];  // the parentheses
    let rule = 0, offset = 0;
    let previous: Token | undefined;    // in the same rule, not a comment

    function end_of_rule() {
        rule++;
        open = [];
        previous = undefined;
    }

    function see_name(token: Token, next: string) {
        const typed = token.from < cursor && cursor <= token.to;
        const skipped = typed || previous?.text === '#program' || previous?.text === '&';
        if (next[0] === '(') {
            open.push({name: skipped ? undefined : token.text, term: token.term, arguments: 0, pool: false});
        } else if (!skipped) {
            const signature = /^\/(\d+)/.exec(next);
            add(token.term ? names.terms : names.predicates, token.text, signature && !token.term ? Number(signature[1]) : 0);
        }
    }

    for (const line of text.split('\n')) {
        const stream = new StringStream(line, 4, 4);
        while (!stream.eol()) {
            stream.start = stream.pos;
            const script = state.until === '#end';
            const kind = asp_parser.token(stream, state);
            const current = stream.current();
            if (current.trim() === '') {
                continue;
            }
            const token = {
                text: current, from: offset + stream.start, to: offset + stream.pos, kind, rule, script: script && kind === null,
                term: terms || open.length > 0 || /^[=<>+*/]$/.test(previous?.text ?? '') || previous?.text === '#const',
            };
            tokens.push(token);
            if (kind === 'comment' || token.script) {
                continue;
            }
            const next = line.slice(stream.pos), group = open.at(-1);
            if (group && group.arguments === 0 && current !== ')') {
                group.arguments = 1;
            }
            if (is_name(current)) {
                see_name(token, next);
            } else if (current === '(') {
                if (!(previous && is_name(previous.text) && previous.to === token.from) && previous?.text[0] !== '@') {
                    open.push({term: true, arguments: 0, pool: false});
                }
            } else if (current === ')') {
                const closed = open.pop();
                if (closed?.name) {
                    add(closed.term ? names.terms : names.predicates, closed.name, closed.arguments);
                }
            } else if (current === ',' && group && !group.pool) {
                group.arguments++;
            } else if (current === ';' && group) {
                group.pool = true;      // p(1,2;3,4) is p(1,2) and p(3,4)
            } else if (current[0] === '@' && next[0] === '(') {
                open.push({term: true, arguments: 0, pool: false});
            }
            previous = token;
            if (kind === 'separator' || (current === '.' && next[0] !== '.' && line[stream.start - 1] !== '.')) {
                end_of_rule();
            }
        }
        offset += line.length + 1;
        if (terms) {
            end_of_rule();
        }
    }
    for (const [, script] of text.matchAll(/#script\s*\(lua\)(.*?)(?:#end|$)/gs)) {
        for (const [, name] of script.matchAll(/^\s*function\s+([a-z_]\w*)\s*\(/gm)) {
            names.functions.add(name);
        }
    }
    let in_template = false;
    if (!terms && /__(apply_)?template__/.test(text)) {
        const rules: Token[][] = [];
        for (const token of tokens) {
            if (token.kind !== 'comment' && !token.script) {
                (rules[token.rule] ??= []).push(token);
            }
        }
        const complete = rules.filter(Boolean);
        names.templates = templates_in(complete, (from, to) => [...scan(text.slice(from, to)).names.predicates.values()]).templates;
        // not the one that is being typed
        names.applications = complete.filter(rule => !(rule[0].from < cursor && cursor <= rule.at(-1)!.to)).flatMap(rule => application_of(rule) ?? []);
        in_template = cursor >= 0 && templates_in(complete.filter(rule => rule.at(-1)!.to < cursor), () => []).open;
    }
    for (const [key, {name}] of names.predicates) {
        if (is_special(name, in_template || names.templates.size > 0)) {
            names.predicates.delete(key);
        }
    }
    return {tokens, names, in_template};
}

function names_of_models(models: Model[], decode: string | undefined): Names {
    const names = no_names(), decoded = new Set<string>();

    function see_terms(terms: Atom[] | undefined) {
        for (const term of terms ?? []) {
            if (names.terms.size >= MAX_TERMS) {
                return;
            }
            if (term.functor) {
                add(names.terms, term.functor, term.terms?.length ?? 0);
            }
            see_terms(term.terms);
        }
    }

    for (const atom of models.flat()) {
        if (atom.predicate === undefined) {
            continue;       // an error, or a term
        }
        if (atom.predicate === decode) {
            decoded.add(atom.str);
            if (decoded.size <= 20) {
                try {
                    merge(names, scan(decode_content(atom).slice(0, MAX_DECODED)).names);
                } catch {
                    // it is not encoded: the ingredient tells it
                }
            }
            continue;
        }
        add(names.predicates, atom.predicate, atom.terms?.length ?? 0,
            atom.str.length > MAX_EXAMPLE ? `${atom.str.slice(0, MAX_EXAMPLE)}…` : atom.str);
        see_terms(atom.terms);
    }
    return names;
}

function merge(names: Names, others: Names) {
    others.predicates.forEach(({name, arity, example}) => add(names.predicates, name, arity, example));
    others.terms.forEach(({name, arity}) => add(names.terms, name, arity));
    others.functions.forEach(name => names.functions.add(name));
    others.templates.forEach((template, name) => names.templates.set(name, template));
    names.applications.push(...others.applications);
}

// the models of an ingredient are the same array until it is computed again
const names_cache = new WeakMap<Model[], {decode: string | undefined, names: Names}>();

function incoming_names({models, decode}: CompletionData): Names {
    if (!models) {
        return no_names();
    }
    let cached = names_cache.get(models);
    if (!cached || cached.decode !== decode) {
        cached = {decode, names: names_of_models(models, decode)};
        names_cache.set(models, cached);
    }
    return cached.names;
}

/** `edge(_,_)`, with the arguments to fill (Tab goes to the next one, and then after them); only the name if it already has a parenthesis. */
function with_arguments({name, arity, example}: Name, followed: boolean, type: string): Completion {
    return {
        label: name,
        detail: arity ? `/${arity}` : undefined,
        type,
        info: example && arity ? `e.g. ${example}` : undefined,
        apply: arity && !followed ? snippet(`${name}(${Array.from({length: arity}, (_, index) => `\${${index + 1}:_}`).join(',')})\${${arity + 1}}`) : undefined,
    };
}

function directives(first: boolean): Completion[] {
    return [
        ...first ? STATEMENTS.map(label => ({label, type: 'keyword', boost: 1})) : [],
        ...AGGREGATES.map(label => ({label, type: 'keyword', apply: snippet(`${label}{\${1}}\${2}`)})),
        ...CONSTANTS.map(label => ({label, type: 'constant'})),
    ];
}

// those that every program can call (see with_lua_library)
let library: Set<string> | undefined;

// the core templates, downloaded only for programs with templates; none if they cannot be
let core: Map<string, Template> | undefined;

const load_core = () => core_interfaces().then(templates => { core = templates; }, () => {});

/** The suggestions at the end of `word`, that starts at `from`. */
function suggestions(text: string, word: string, from: number, data: CompletionData): Completion[] {
    const cursor = from + word.length;
    const {tokens, names, in_template} = scan(text, {terms: data.terms, cursor});
    // the token with the end of the word: a lonely @ or # is one too
    const at_cursor = tokens.find(token => token.from < cursor && cursor <= token.to);
    // nothing is written yet: only the arguments of an application are suggested
    const token = word === '' && at_cursor?.kind !== 'string' ? at_cursor ?? tokens.findLast(token => token.to <= cursor) : at_cursor;
    if (!token || token.script || token.kind === 'comment' || token.kind === 'number') {
        return [];
    }
    const rule = tokens.filter(other => other.rule === token.rule && other.kind !== 'comment');
    const before = rule.filter(other => other.to <= (token.kind === 'string' ? token.from : from));
    if (token.kind === 'string') {
        return before.length === 2 && before[0].text === APPLY && before[1].text === '(' && from === token.from + 1 ?
            template_names(text, token, cursor, new Map([...incoming_names(data).templates, ...names.templates]), core ?? new Map()) : [];
    }
    if (word === '' && !rule.some(({text}) => text === APPLY || text === '__theory__')) {
        return [];
    }
    if (word[0] === '#') {
        return directives(before.length === 0);
    }
    const followed = text[cursor] === '(';
    if (word[0] === '&') {
        return token.term || before[0]?.text === '#theory' ? [] : theory_atoms(/^\s*[{(]/.test(text.slice(cursor)));
    }
    const incoming = incoming_names(data);
    const template_of = (name: string) => names.templates.get(name) ?? incoming.templates.get(name) ?? core?.get(name);
    for (const application of [...names.applications, ...incoming.applications]) {
        predicates_of_application(application, template_of(application.template)).forEach(({name, arity}) => add(names.predicates, name, arity));
    }
    const in_arguments = names_in_arguments(before, rule, text.slice(cursor), [...incoming.predicates.values(), ...names.predicates.values()], template_of);
    if (in_arguments) {
        return in_arguments;
    }
    if (word[0] === '@') {
        library ??= scan(lua_lib()).names.functions;
        return [...new Set([...names.functions, ...incoming.functions, ...library])].map(name => ({label: `@${name}`, type: 'function'}));
    }
    if (/^_*[A-Z]/.test(word)) {
        const variables = tokens.filter(other => other.rule === token.rule && other !== token && other.kind === 'variable' && other.text !== '_');
        return [...new Set(variables.map(({text}) => text))].map(label => ({label, type: 'variable'}));
    }
    const kind = token.term ? 'terms' : 'predicates';
    if (word === '') {
        return [];
    }
    const known = new Map([...names[kind], ...incoming[kind]]);     // those that arrive have an example
    if (kind === 'predicates' && WITH_SIGNATURES.includes(before[0]?.text) && before.slice(1).every(({text}) => text === '-')) {
        return [...known.values()].map(({name, arity, example}) => ({label: `${name}/${arity}`, type: 'function', info: example && `e.g. ${example}`}));
    }
    const special = kind === 'predicates' && before.length === 0 ? special_names(word, in_template, followed) : [];
    return [...special, ...[...known].map(([key, name]) => ({
        ...with_arguments(name, followed, token.term && !name.arity ? 'constant' : 'function'),
        boost: incoming[kind].has(key) ? 1 : 0,
    }))];
}

export function asp_completion_source(get_data: () => CompletionData): CompletionSource {
    return ({state, pos, explicit}: CompletionContext): CompletionResult | null | Promise<CompletionResult | null> => {
        if (state.readOnly) {
            return null;
        }
        const text = state.doc.toString(), data = get_data();
        const with_templates = !data.terms && (text.includes(APPLY) || incoming_names(data).applications.length > 0);
        const line = state.doc.lineAt(pos), line_before = line.text.slice(0, pos - line.from);
        const template = with_templates ? /__apply_template__\s*\(\s*"([^"\n]*)$/.exec(state.sliceDoc(Math.max(0, pos - 200), pos))?.[1] : undefined;
        const word = template ?? /(?:[#&][a-z]*|@?[\w']*)$/.exec(line_before)![0];
        if (template === undefined && (/^\d/.test(word) || (word === '' && !explicit) || (!explicit &&
            ((word.length < MIN_LENGTH && !/^[#@&]/.test(word)) || /[\w']/.test(line.text[pos - line.from] ?? ''))))) {
            return null;
        }
        const result = (): CompletionResult | null => {
            const options = suggestions(text, word, pos - word.length, data);
            // nothing to add to a complete word: Enter must give a new line
            if (options.length === 0 || (!explicit && options.some(({label, apply}) => label === word && apply === undefined))) {
                return null;
            }
            return {from: pos - word.length, options};
        };
        return with_templates && !core ? load_core().then(result) : result();
    };
}

/** The suggestions, for an editor with the language `asp`. */
export function asp_completion(get_data: () => CompletionData = () => ({})): Extension {
    const data = [{autocomplete: asp_completion_source(get_data)}];
    return EditorState.languageData.of(() => data);
}
