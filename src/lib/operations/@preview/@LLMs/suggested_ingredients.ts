// Changes to the recipe suggested in an answer of the assistants (ingredients to add, change, replace or remove), that
// the user can accept: how the model is told to write them, how they are found and read, and what is wrong in them. The operations are given by the caller: it can be
// tested and measured outside the app.
import {options_problem} from "$lib/operations/@LLMs/mcp_context";
import {similar_operations} from "./local_assistant_prompt";

export const HOW_TO_SUGGEST = `A question about what is there (read the input, explain the recipe) needs only its answer, in a few sentences, with no block. When the answer is to add ingredients to the recipe, always end it with one block as this, that the user can add with a click:
\`\`\`recipe
- operation: Search Models
  after: 2
  options:
    rules: |
      reach(X,Y) :- link(X,Y).
\`\`\`
Write in it all the new ingredients, in order, and none of the others; only the options to change, with their exact names; texts always after "|". No other block with ingredients, no drafts.
The first one says where they go: \`after\` is the number of the ingredient just before them, usually the last one of the recipe; 0 to put them at the start, 1 to put them between the ingredients 1 and 2.`;

/** Not for local models: Qwen 3.5 4B did what was asked in 4 questions of 10, and changed another ingredient than the one to fix. */
export const HOW_TO_CHANGE = `The same block can also change and remove the ingredients that are there, by their numbers:
\`\`\`recipe
- change: 1
  options:
    number: 0
- remove: 3
\`\`\`
\`change\` has only the options that become different, each with its whole new value; the others stay as they are. With also another \`operation\`, it replaces the ingredient. All the numbers are those of the recipe that you see. To fix or modify an ingredient, change it: do not add a corrected copy. For something new, such as showing or computing something else, add ingredients: those that are there are the work of the user, and are replaced or removed only if the user wants it. If it is not clear which ingredient the user means, ask, without a block.`;

/**
 * Whether a local model is told how to write them, by the size in its name. Measured with 12 questions: Qwen 3.5 4B wrote
 * 10 good blocks of 11; 2B only 3 of 11, with invented options, and it chose the wrong operation more often.
 */
export function can_suggest(model: string): boolean {
    const size = /(?:^|-)(\d+(?:\.\d+)?)B(?:-|$)/i.exec(model)?.[1];
    return size !== undefined && Number(size) >= 3.5;
}

export interface SeenIngredient {
    id: string;
    operation: string;
    options: Record<string, unknown>;
}

/** The recipe when an answer was written. A class: the state of Svelte does not wrap it, nor the options in it. */
export class SeenRecipe {
    readonly ingredients: SeenIngredient[];

    /** The model was given the ingredients from the number `first` to `last`, with texts of at most `text_limit` characters. */
    constructor(ingredients: readonly SeenIngredient[], readonly first: number, readonly last: number, readonly text_limit = Infinity) {
        // the options are replaced when they are edited, never changed in place: a reference is enough
        this.ingredients = ingredients.map(({id, operation, options}) => ({id, operation, options}));
    }

    with_limit(text_limit: number): SeenRecipe {
        return new SeenRecipe(this.ingredients, this.first, this.last, text_limit);
    }

    /** Those that can be changed, by number. */
    get given(): Map<number, SeenIngredient> {
        return new Map(this.ingredients.slice(this.first - 1, this.last).map((ingredient, index) => [this.first + index, ingredient]));
    }
}

export interface Suggestion {
    kind: 'add' | 'change' | 'replace' | 'remove';
    operation: string;
    /** To add or replace: those that are not the default. To change: those that become different. */
    options: Record<string, unknown>;
    /** To add: the number of the ingredient that comes before it. Undefined for the last one, or to follow the previous addition. */
    after?: number;
    /** To change, replace or remove: the number of the ingredient. */
    target?: number;
    /** Why it cannot be done. */
    problem?: string;
    /** What the user should know before accepting it. */
    warning?: string;
    /** Possible, but it is probably a mistake. */
    doubt?: string;
    /** A change that changes nothing. */
    idle?: boolean;
}

/** The recipe after the user accepted a suggestion, to know if it was undone. */
export interface Accepted {
    /** The ids of the ingredients that were added. */
    added: string[];
    /** What the others became, by id; undefined if removed. */
    became: Record<string, string | undefined>;
}

export interface Suggestions {
    ingredients: Suggestion[];
    /** It cannot be read. */
    problem?: string;
}

export type Part = {type: 'text' | 'recipe', content: string};

/** The text of an answer, and the blocks with ingredients in it: only those that are complete. */
export function split_suggestions(text: string): Part[] {
    const parts: Part[] = [];
    let from = 0;
    for (const found of text.matchAll(/^([ \t]*)```[ \t]*([\w-]*)[ \t]*\n([^]*?)\n\1```[ \t]*$/gm)) {
        const [block, indent, language, code] = found;
        const lines = code.split('\n').map(line => line.startsWith(indent) ? line.slice(indent.length) : line);
        if (!/^(recipe|ya?ml|)$/i.test(language) || !/^(- )?[ ]*["']?(operation["']?:|(change|replace|remove)["']?:[ ]*\[?[ ]*["'#]?\d)/m.test(lines.join('\n'))) {
            continue;
        }
        if (text.slice(from, found.index).trim() !== '') {
            parts.push({type: 'text', content: text.slice(from, found.index)});
        }
        const content = lines.join('\n');
        if (!parts.some(part => part.type === 'recipe' && part.content.trim() === content.trim())) {     // models repeat themselves
            parts.push({type: 'recipe', content});
        }
        from = found.index + block.length;
    }
    if (text.slice(from).trim() !== '' || parts.length === 0) {
        parts.push({type: 'text', content: text.slice(from)});
    }
    return parts;
}

/**
 * YAML takes " #" for a comment, and refuses values that start with "%", "{" or "@"...: models forget it, and a program
 * would lose its directives without a word. The texts on one line are quoted; those after "|" are left as they are.
 */
export function quote_texts(yaml: string): string {
    let block: number | undefined;      // indentation of the option whose text is on the next lines
    return yaml.split('\n').map(line => {
        const indentation = line.search(/\S/);
        if (block !== undefined && (indentation === -1 || indentation > block)) {
            return line;
        }
        block = undefined;
        const found = /^(\s*(?:- )?\s*["']?[\w ]+["']?:)[ \t]+(\S.*)$/.exec(line);
        if (!found) {
            return line;
        }
        const [, name, value] = found;
        if (/^[|>][-+\d]*\s*(#.*)?$/.test(value)) {
            block = name.search(/[^\s-]/);
            return line;
        }
        const is_data = /^(["'[]|\{\s*["'}])/.test(value);      // quoted already, a list, an object in JSON
        return is_data || !/(^|\s)#|^[%{@&*!`]|: |:$/.test(value) ? line : `${name} ${JSON.stringify(value.trimEnd())}`;
    }).join('\n');
}

const EXPANDS_TEMPLATES = '@dumbo/Expand Templates';

/**
 * Whether the rules of an ingredient apply templates that nobody expands: they are only facts for clingo, which gives
 * no error, and the rules of the templates are missing. `others`: the operations that can come after it.
 */
export function templates_problem({operation, options}: {operation: string, options: Record<string, unknown>}, others: string[]): string | undefined {
    const encodes = operation === 'Encode';
    const text = encodes ? options.content : ['Search Models', 'Optimize', 'Union', 'Intersection'].includes(operation) ? options.rules : undefined;
    if (typeof text !== 'string' || !/\b__(apply_)?template__\s*\(/.test(text.replace(/%\*[^]*?\*%|%.*/g, ''))
        || others.some(name => name === EXPANDS_TEMPLATES || (encodes && name.startsWith('@dumbo/')))) {
        return undefined;
    }
    return `${encodes ? 'No ingredient expands the templates in Encode' : `${operation} does not expand templates`}: \`__apply_template__\` is only a fact for clingo, and the rules of the template are missing. `
        + `Use Encode with the program, ${EXPANDS_TEMPLATES}, and Search Models that decodes the result; or write the expanded rules`;
}

type Step = {operation: string, options: Record<string, unknown>, from?: Suggestion};

/** The recipe with the suggestions, from the first ingredient that the model saw to the assistant. */
function recipe_with(ingredients: Suggestion[], {ingredients: given, defaults}: Kitchen): Step[] {
    const steps: (Step & {number?: number})[] = [...given].map(([number, {operation, options}]) => ({number, operation, options}));
    let last: Step | undefined;
    for (const from of ingredients) {
        const {kind, target, operation, options, after} = from;
        const index = steps.findIndex(({number}) => number !== undefined && number === target);
        if (kind === 'add') {
            const before = after !== undefined ? steps.findLastIndex(({number}) => number !== undefined && number <= after) :
                last ? steps.indexOf(last) : steps.length - 1;
            const step = {operation, options: {...defaults(operation), ...options}, from};
            steps.splice(before + 1, 0, step);
            last = step;
        } else if (index !== -1) {
            steps[index] = {number: target, operation, options: {...(kind === 'change' ? steps[index].options : defaults(operation)), ...options}, from};
        }
    }
    return steps.filter(({from}) => from?.kind !== 'remove');
}

/** The expanded program is only a text if no ingredient below solves it: models put it below the one that should. */
function check_order(ingredients: Suggestion[], kitchen: Kitchen): void {
    // changed to solve the program that is added below it: it can only be a mistake on the place
    const [first, ...others] = ingredients.filter(({kind}) => kind === 'add');
    const solver = ingredients.find(({kind, options}) => kind === 'change' && options.decode_predicate !== undefined);
    const makes_program = [first, ...others].some(item => item?.operation === EXPANDS_TEMPLATES
        && ({...kitchen.defaults(item.operation), ...item.options}).program_predicate === solver?.options.decode_predicate);
    if (solver && makes_program && others.every(({after}) => after === undefined) && [first, ...others].every(({options}) => options.decode_predicate === undefined)
        && (first.after === undefined || first.after >= solver.target)) {
        first.after = solver.target - 1;
    }
    const steps = recipe_with(ingredients, kitchen);
    steps.forEach(({operation, options, from}, index) => {
        const predicate = options.program_predicate;
        if (from && operation === EXPANDS_TEMPLATES && !steps.slice(index + 1).some(({operation, options}) => options.decode_predicate === predicate || operation === EXPANDS_TEMPLATES)) {
            from.doubt ??= `No ingredient below ${EXPANDS_TEMPLATES} solves the program in ${predicate}: a Search Models with decode_predicate ${predicate} must come after it (to use one that is already there, add Encode and ${EXPANDS_TEMPLATES} above it)`;
        }
    });
}

export interface Kitchen {
    /** The names of the operations. */
    operations: string[];
    /** All the options of an operation, with their defaults. */
    defaults: (operation: string) => Record<string, unknown>;
    /** Those that can be changed: what the model saw, by number. */
    ingredients: Map<number, {operation: string, options: Record<string, unknown>}>;
    /** Texts longer than this were given to the model only in part. */
    text_limit: number;
    /** The options that are left to the user: those of every ingredient, as `show`, and the height. */
    common: string[];
}

const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9@/&-]/g, '');

function warning_of(operation: string, options: Record<string, unknown>): string | undefined {
    const text = JSON.stringify(options);
    const hosts = [...new Set([...text.matchAll(/\bhttps?:\/\/([^\s/"'\\<>?#]+)/gi)].map(([, host]) => host))];
    const warnings = [
        ...(operation === 'Javascript' ? ['It runs JavaScript in this page: add it only if you understand its code.'] : []),
        ...(hosts.length > 0 ? [`It names ${hosts.join(', ')}: check that you know ${hosts.length === 1 ? 'this site' : 'these sites'}.`] : []),
    ];
    return warnings.join(' ') || undefined;
}

/** The value in the type of the option: YAML, and small models, are not precise about it. */
function in_type(value: unknown, usual: unknown, load: (yaml: string) => unknown): unknown {
    if (typeof usual === 'string') {
        return value === null ? '' : ['number', 'boolean'].includes(typeof value) ? `${value}` :
            typeof value === 'string' ? value.replace(/\n+$/, '') : value;       // YAML adds a new line after the texts with "|"
    }
    if (typeof usual === 'number') {
        return typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : value;
    }
    if (Array.isArray(usual) && typeof value === 'string') {     // one item, or a list written as a text
        try {
            const read = load(value);
            return Array.isArray(read) ? read : [value];
        } catch {
            return [value];
        }
    }
    return value;
}

type Load = (yaml: string) => unknown;

/** The options of the model, in their types, without those left to the user. */
function options_of(wanted: object, all: Record<string, unknown>, common: string[], load: Load): Record<string, unknown> {
    return Object.fromEntries(Object.entries(wanted)
        .filter(([name, value]) => !common.includes(name) && name !== 'on_error' && (name !== 'operation' || name in all)
            && (value !== null || all[name] === null))      // nothing was written
        .map(([name, value]) => [name, in_type(value, all[name], load)]));
}

const same = (first: unknown, second: unknown) => JSON.stringify(first) === JSON.stringify(second);

function without(options: Record<string, unknown>, names: string[]): Record<string, unknown> {
    return Object.fromEntries(Object.entries(options).filter(([name]) => !names.includes(name)));
}

function check(item: any, {operations, defaults, ingredients, text_limit, common}: Kitchen, load: Load): Suggestion {
    const {operation: beside, options: first, after, change, replace, remove, ...others} = item ?? {};
    const written = beside ?? first?.operation;      // some models write it among the options
    const given = first?.operation && typeof first.options === 'object' ? first.options : first;
    // or "change" the ingredient that they want after the last one
    const is_new = written && !ingredients.has(Number(change ?? replace)) && Number(change ?? replace) === Math.max(0, ...ingredients.keys()) + 1;
    const number = is_new ? undefined : change ?? replace ?? remove;
    const kind = number === undefined ? 'add' : remove !== undefined ? 'remove' : 'change';
    const nothing = {kind, operation: typeof written === 'string' ? written : '?', options: {}} as const;

    let target: number | undefined;
    let current: {operation: string, options: Record<string, unknown>} | undefined;
    if (kind !== 'add') {
        target = Number(String(number).replace('#', ''));
        current = ingredients.get(target);
        if (current === undefined) {
            return {...nothing, target, problem: `there is no ingredient #${number} among those above the assistant that it can see`};
        }
        if (current.options.readonly) {
            return {kind, target, operation: current.operation, options: {}, problem: `#${target} is read-only`};
        }
        if (kind === 'remove') {
            return {kind, target, operation: current.operation, options: {}};
        }
    }

    if (current === undefined && typeof written !== 'string') {
        return {...nothing, problem: 'an ingredient has no operation'};
    }
    const wanted_operation = written ?? current.operation;
    const operation = wanted_operation === current?.operation || plain(`${wanted_operation}`) === plain(current?.operation ?? '') ? current.operation :
        operations.find(name => name === wanted_operation) ?? operations.find(name => plain(name) === plain(`${wanted_operation}`));
    if (operation === undefined) {
        const similar = similar_operations(`${wanted_operation}`, operations);
        return {...nothing, target, problem: `there is no operation "${wanted_operation}"${similar.length > 0 ? `; similar ones: ${similar.join(', ')}` : ''}`};
    }
    let wanted = given ?? others;       // some models write the options beside the operation
    if (typeof wanted === 'string' && wanted.startsWith('{')) {     // on one line: quoted by quote_texts
        try {
            wanted = load(wanted);
        } catch {
            // reported below
        }
    }
    if (typeof wanted !== 'object' || Array.isArray(wanted)) {
        return {kind, target, operation, options: {}, problem: `the options of ${operation} must be a list of names and values`};
    }
    const all = defaults(operation);
    const changes = current?.operation === operation;
    const usual = changes ? {...all, ...current.options} : all;
    const options = options_of(wanted, usual, common, load);
    const problem = options_problem(operation, options, without(all, common), changes ? without(current.options, common) : {});
    const result = Object.fromEntries(Object.entries(options).filter(([name, value]) => !same(value, usual[name])));
    const cut = Object.keys(result).filter(name => /\[\.\.\. \d+ characters left out \.\.\.\]/.test(JSON.stringify(result[name]))
        || (changes && typeof current.options[name] === 'string' && (current.options[name] as string).length > text_limit));
    const {number: models, raises} = {...usual, ...result};
    const doubt = operation === 'Search Models' && models === 0 && raises !== false && ('number' in result || 'raises' in result)
        ? 'With number 0 there is an error if a model is found: for all the models, raises must be false' : undefined;
    const idle = changes && Object.keys(result).length === 0;
    return {
        ...(idle ? {idle} : {}),
        ...(doubt ? {doubt} : {}),
        kind: kind === 'add' || changes ? kind : 'replace',
        ...(kind === 'add' && Number.isInteger(after) && after >= 0 ? {after} : {}),
        ...(target === undefined ? {} : {target}),
        operation,
        options: result,
        problem: problem ?? (cut.length > 0 ? `the assistant has seen only a part of ${cut.join(', ')} in #${target ?? '?'}: its new text would lose the rest` :
            idle ? `#${target} ${ALREADY}` : undefined),
        warning: warning_of(operation, result),
    };
}

const ALREADY = 'is already like this';

/** The ingredients of a block, ready to be added or changed, or with what is wrong in them. */
export async function read_suggestions(yaml: string, kitchen: Kitchen): Promise<Suggestions> {
    const {load} = await import('js-yaml');
    let read: any;
    try {
        read = load(quote_texts(yaml));
    } catch (error) {
        return {ingredients: [], problem: `the block is not valid YAML: ${String((error as Error).message).split('\n')[0]}`};
    }
    const list = Array.isArray(read) ? read : Array.isArray(read?.ingredients) ? read.ingredients : Array.isArray(read?.recipe) ? read.recipe : [read];
    const items = list.flatMap((item: any) => Array.isArray(item?.remove) ? item.remove.map((remove: unknown) => ({remove})) : [item]);
    const all: Suggestion[] = items.map((item: any) => check(item, kitchen, load));
    // some models write again also what stays as it is
    const ingredients = all.some(({idle}) => !idle) ? all.filter(({idle, problem}) => !idle || !problem?.endsWith(ALREADY)) : all;
    const operations = [...kitchen.ingredients.values(), ...ingredients.filter(({kind}) => kind !== 'remove')].map(({operation}) => operation);
    for (const ingredient of ingredients) {
        ingredient.problem ??= templates_problem(ingredient, operations);
    }
    const first = ingredients.find(({kind}) => kind === 'add');
    if (first && first.after === undefined && Number.isInteger(read?.after) && read.after >= 0) {
        first.after = read.after;
    }
    // an ingredient after the one just added: some models count also that
    let last: number | undefined;
    for (const ingredient of ingredients) {
        if (ingredient.kind === 'add' && ingredient.after !== undefined) {
            const follows = last !== undefined && (ingredient.after === last || ingredient.after === last + 1);
            last = ingredient.after;
            if (follows) {
                delete ingredient.after;
            }
        }
    }
    if (ingredients.every(({problem}) => !problem)) {
        check_order(ingredients, kitchen);
    }
    const targets = ingredients.flatMap(({target}) => target ?? []);
    const twice = targets.find((target, index) => targets.indexOf(target) !== index);
    return {ingredients, ...(twice === undefined ? {} : {problem: `#${twice} is changed twice`})};
}

/** What to ask to the model before the user sees its suggestions: it writes them also with operations that it has not read about. */
export function check_request({ingredients, problem}: Suggestions, documentation: string[]): string {
    const problems = [problem, ...ingredients.map(({problem}) => problem)].filter(found => found !== undefined);
    return [
        'SYSTEM: The user has not seen this answer yet: check it first.',
        ...(problems.length > 0 ? [`These changes to the recipe cannot be done: ${problems.join('; ')}.`] : []),
        ...ingredients.flatMap(({doubt}) => doubt ? [`${doubt}.`] : []),
        ...documentation,
        'Follow the data: does each ingredient receive the atoms that it needs, in the format that it wants, from those before it, or from the input? Add the steps that are missing, but no facts that the user did not give. ' +
            'Then write the whole answer for the user, who sees nothing of what is above: first a few words on what you found, what the ingredients do, and which atoms they need that may be missing; then the block, corrected where needed. Do not mention this check, nor a previous answer: for the user this one is the first.',
    ].join('\n\n');
}

/** What of an ingredient the model can change, to know if it was edited: not the height, nor what every ingredient has. */
export function content_of({operation, options}: Pick<SeenIngredient, 'operation' | 'options'>, common: string[]): string {
    return JSON.stringify([operation, without(options, [...common, 'on_error'])]);
}

export type Line = {kind: 'same' | 'old' | 'new' | 'gap', text: string};

/** The lines of the new text, with those that were changed and a few around them. */
export function changed_lines(old_text: string, new_text: string, around = 2): Line[] {
    const [before, after] = [old_text, new_text].map(text => text === '' ? [] : text.split('\n'));
    const [n, m] = [before.length, after.length];
    let lines: Line[];
    if (n * m > 1_000_000) {
        lines = [...before.map(text => ({kind: 'old' as const, text})), ...after.map(text => ({kind: 'new' as const, text}))];
    } else {
        // the longest common subsequence
        const length = Array.from({length: n + 1}, () => new Uint32Array(m + 1));
        for (let i = n - 1; i >= 0; i--) {
            for (let j = m - 1; j >= 0; j--) {
                length[i][j] = before[i] === after[j] ? length[i + 1][j + 1] + 1 : Math.max(length[i + 1][j], length[i][j + 1]);
            }
        }
        lines = [];
        for (let i = 0, j = 0; i < n || j < m;) {
            if (i < n && j < m && before[i] === after[j]) {
                lines.push({kind: 'same', text: before[i++]});
                j++;
            } else if (i < n && (j === m || length[i + 1][j] >= length[i][j + 1])) {
                lines.push({kind: 'old', text: before[i++]});
            } else {
                lines.push({kind: 'new', text: after[j++]});
            }
        }
    }
    const near = lines.map((_, index) => lines.slice(Math.max(index - around, 0), index + around + 1).some(({kind}) => kind !== 'same'));
    return lines.flatMap((line, index) => near[index] ? [line] : index === 0 || near[index - 1] ? [{kind: 'gap' as const, text: ''}] : []);
}

/** Where to add them, before the Interceptor and not just after it, as it is there for them: `then` are the ids of the ingredients when the answer was written, `now` the current ones, `assistant` is above none of them. */
export function place_of(after: number | undefined, then: string[], now: string[], assistant: string, interceptor?: string): number {
    const end = Math.max(now.indexOf(assistant), 0);
    if (after === 0) {
        return 0;
    }
    const marked = interceptor === undefined ? -1 : now.indexOf(interceptor);
    const index = after === undefined ? -1 : now.indexOf(then[after - 1]);
    if (index === -1 && marked !== -1 && marked < end) {
        return marked;
    }
    const place = index === -1 || index >= end ? end : index + 1;
    return marked !== -1 && place === marked + 1 ? marked : place;
}
