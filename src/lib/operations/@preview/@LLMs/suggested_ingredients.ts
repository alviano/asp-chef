// Ingredients suggested in an answer of the assistants, that the user can add to the recipe: how the model is told to
// write them, how they are found and read, and what is wrong in them. The operations are given by the caller: it can be
// tested and measured outside the app.
import {options_problem} from "$lib/operations/@LLMs/mcp_context";
import {similar_operations} from "./local_assistant_prompt";

export const HOW_TO_SUGGEST = `When the answer is to add ingredients to the recipe, always end it with one block as this, that the user can add with a click:
\`\`\`recipe
- operation: Search Models
  after: 2
  options:
    rules: |
      reach(X,Y) :- link(X,Y).
\`\`\`
Write in it all the new ingredients, in order, and none of the others; only the options to change, with their exact names; texts always after "|". No other block with ingredients, no drafts.
The first one says where they go: \`after\` is the number of the ingredient just before them, usually the last one of the recipe; 0 to put them at the start, 1 to put them between the ingredients 1 and 2.`;

/**
 * Whether a local model is told how to write them, by the size in its name. Measured with 12 questions: Qwen 3.5 4B wrote
 * 10 good blocks of 11; 2B only 3 of 11, with invented options, and it chose the wrong operation more often.
 */
export function can_suggest(model: string): boolean {
    const size = /(?:^|-)(\d+(?:\.\d+)?)B(?:-|$)/i.exec(model)?.[1];
    return size !== undefined && Number(size) >= 3.5;
}

export interface Suggestion {
    operation: string;
    /** Only those that the model wrote, and that are not the default. */
    options: Record<string, unknown>;
    /** Why it cannot be added. */
    problem?: string;
    /** What the user should know before adding it. */
    warning?: string;
}

export interface Suggestions {
    ingredients: Suggestion[];
    /** The number of the ingredient after which to add them; undefined for the last one. */
    after?: number;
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
        if (!/^(recipe|ya?ml|)$/i.test(language) || !/^(- )?[ ]*["']?operation["']?:/m.test(lines.join('\n'))) {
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

export interface Kitchen {
    /** The names of the operations. */
    operations: string[];
    /** All the options of an operation, with their defaults. */
    defaults: (operation: string) => Record<string, unknown>;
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

function check(item: any, {operations, defaults, common}: Kitchen, load: (yaml: string) => unknown): Suggestion {
    const {operation: written, options: given, after: _after, ...others} = item ?? {};
    if (typeof written !== 'string') {
        return {operation: '?', options: {}, problem: 'an ingredient has no operation'};
    }
    const operation = operations.find(name => name === written) ?? operations.find(name => plain(name) === plain(written));
    if (operation === undefined) {
        const similar = similar_operations(written, operations);
        return {operation: written, options: {}, problem: `there is no operation "${written}"${similar.length > 0 ? `; similar ones: ${similar.join(', ')}` : ''}`};
    }
    const all = defaults(operation);
    const wanted = given ?? others;       // some models write the options beside the operation
    if (typeof wanted !== 'object' || Array.isArray(wanted)) {
        return {operation, options: {}, problem: `the options of ${operation} must be a list of names and values`};
    }
    const options = Object.fromEntries(Object.entries(wanted)
        .filter(([name]) => !common.includes(name) && name !== 'on_error')
        .map(([name, value]) => [name, in_type(value, all[name], load)]));
    const problem = options_problem(operation, options, Object.fromEntries(Object.entries(all).filter(([name]) => !common.includes(name))));
    return {
        operation,
        options: Object.fromEntries(Object.entries(options).filter(([name, value]) => JSON.stringify(value) !== JSON.stringify(all[name]))),
        problem,
        warning: warning_of(operation, options),
    };
}

/** The ingredients of a block, ready to be added or with what is wrong in them. */
export async function read_suggestions(yaml: string, kitchen: Kitchen): Promise<Suggestions> {
    const {load} = await import('js-yaml');
    let read: any;
    try {
        read = load(quote_texts(yaml));
    } catch (error) {
        return {ingredients: [], problem: `the block is not valid YAML: ${String((error as Error).message).split('\n')[0]}`};
    }
    const list = Array.isArray(read) ? read : Array.isArray(read?.ingredients) ? read.ingredients : Array.isArray(read?.recipe) ? read.recipe : [read];
    const after = [read?.after, ...list.map((item: any) => item?.after)].find(value => value !== undefined);
    return {
        ingredients: list.map((item: any) => check(item, kitchen, load)),
        ...(Number.isInteger(after) && after >= 0 ? {after} : {}),
    };
}

/** Where to add them: `then` are the ids of the ingredients when the answer was written, `now` the current ones, `assistant` is above none of them. */
export function place_of(after: number | undefined, then: string[], now: string[], assistant: string): number {
    const end = Math.max(now.indexOf(assistant), 0);
    if (after === 0) {
        return 0;
    }
    const index = after === undefined ? -1 : now.indexOf(then[after - 1]);
    return index === -1 || index >= end ? end : index + 1;
}
