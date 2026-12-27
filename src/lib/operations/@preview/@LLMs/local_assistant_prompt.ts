// What the local assistant tells its model: the operations of ASP Chef, the recipe, the models that arrive and the
// errors, within the size of the context. No imports but types: it can be measured outside the app.

import {readable_input} from "./input_text";
import {call_messages} from "./tools";
import type {Accepted, SeenRecipe} from "./suggested_ingredients";

export interface ChatMessage {
    role: 'user' | 'assistant';
    content: string;
    /** Something went wrong: shown to the user, not sent to the model. */
    error?: string;
    /** For the user, under the answer. */
    note?: string;
    collapsed?: boolean;
    /** What it is, if it is only a step before the answer: a request to ASP Chef, or a draft. */
    step?: string;
    showThinking?: boolean;
    /** The recipe when it was written. */
    seen?: SeenRecipe;
    /** What the user accepted of it, for each block. */
    accepted?: Record<string, Accepted>;
}

export const TOOL = '@@ASP_CHEF_TOOL';

/** The operations that the model can suggest, one for each line. Those with a prefix (@dumbo/...) are left out: many, and special.
 * With `options_of`, for the models with a large context, also the names of their options, or they invent some; what
 * expands templates; and the names of those with a prefix, or they say that these do not exist. */
export function operations_list(descriptions: Record<string, string>, options_of?: (operation: string) => string[]): string {
    const others = options_of ? Object.keys(descriptions).filter(operation => /^@(?!deprecated)/.test(operation) && operation !== '@dumbo/Expand Templates') : [];
    return Object.entries(descriptions)
        .filter(([operation]) => !/^[@&]/.test(operation) || (options_of && operation === '@dumbo/Expand Templates'))
        .map(([operation, description]) => {
            const options = options_of?.(operation) ?? [];
            return `- ${operation}: ${description.length > 110 ? `${description.slice(0, 109)}…` : description}`
                + (options.length > 0 ? ` (options: ${options.join(', ')})` : '');
        })
        .concat(others.length > 0 ? [`\nThere are also these, for special cases or if the user names them, with or without the prefix; request their documentation before you use them: ${others.join(', ')}`] : [])
        .join('\n');
}

// only one tool: a small model told of two adds requests to its answers (measured with Qwen 3.5 2B)
export function system_message(prompt: string, operations: string): string {
    return `${prompt}

Use only the operations of this list, with their exact names:
${operations}

Before explaining the options of an operation, read its documentation, unless it is already in the conversation. To read it, reply only with:
${TOOL} DOC <operation>`;
}

/** The text, or its start and its end if it is longer than `max`. */
export function shorten(text: string, max: number): string {
    if (text.length <= max) {
        return text;
    }
    const start = Math.ceil(max * 0.7);
    const end = Math.floor(max * 0.3);
    return `${text.slice(0, start)}\n[... ${text.length - start - end} characters left out ...]\n${end > 0 ? text.slice(-end) : ''}`;
}

/** The value with its long texts shortened. */
export function shorten_texts<T>(value: T, max: number): T {
    if (typeof value === 'string') {
        return shorten(value, max) as T;
    }
    if (Array.isArray(value)) {
        return value.map(item => shorten_texts(item, max)) as T;
    }
    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shorten_texts(item, max)])) as T;
    }
    return value;
}

/** The first models that arrive, as long as they are within `max` characters. */
/** Of the models, without values: `link/2`; at most `max`, and not all the atoms are looked at if they are many. */
export function predicates_of(models: {predicate?: string, terms?: unknown[], strongly_negated?: boolean}[][], max = 40): string[] {
    const names = new Set<string>();
    let left = 50_000;
    for (const atoms of models.slice(0, 20)) {
        for (const {predicate, terms, strongly_negated} of atoms.slice(0, left)) {
            if (predicate) {
                names.add(`${strongly_negated && !predicate.startsWith('-') ? '-' : ''}${predicate}/${terms?.length ?? 0}`);
            }
        }
        left = Math.max(left - atoms.length, 0);
    }
    return names.size <= max ? [...names] : [...[...names].slice(0, max), `and ${names.size - max} more`];
}

export function models_text(models: string[][], max: number): string {
    if (models.length === 0) {
        return 'No models arrive here.';
    }
    const shown: string[] = [];
    let left = max;
    for (const atoms of models.slice(0, 3)) {
        const text = atoms.length === 0 ? '(empty model)' : atoms.map(atom => `${atom}.`).join(' ');
        if (shown.length > 0 && text.length > left) {
            break;
        }
        shown.push(shorten(text, Math.max(left, 200)));
        left -= text.length;
    }
    return `${models.length} ${models.length === 1 ? 'model arrives' : 'models arrive'} here${shown.length < models.length ? `; the first ${shown.length}` : ''}:\n${shown.join('\n§\n')}`;
}

const COMMON_WORDS = new Set(`about above after all and any are atom atoms before below can does each for from get give have how input into just keep like
    make model models need not of one only operation operations option options output put recipe second set show some that the their them then there these this turn use used using
    value values want what when where which why will with would you`.split(/\s+/));

const words_of = (text: string) => (text.toLowerCase().match(/[a-z][a-z0-9.]{2,}/g) ?? []).map(word => word.replace(/(?<=...)(ing|ed|es|s)$/, ''));

/** The operations that share words with the question, best first: those of the name count more. */
export function relevant_operations(question: string, descriptions: Record<string, string>, max = 3): string[] {
    const words = new Set(words_of(question).filter(word => !COMMON_WORDS.has(word)));
    // those with a prefix only if they are named: "Register API Key"
    const named = Object.keys(descriptions).filter(operation => /^@(?!deprecated)/.test(operation)
        && ` ${question.toLowerCase().replace(/[^a-z0-9.&]+/g, ' ')} `.includes(` ${operation.split('/').at(-1).toLowerCase()} `));
    return [...named, ...Object.entries(descriptions)
        .filter(([operation]) => !/^[@&]/.test(operation))
        .map(([operation, description], position) => {
            const name = words_of(operation);
            const found = (list: string[]) => new Set(list.filter(word => words.has(word))).size;
            return {operation, position, score: 3 * found(name) / Math.max(name.length, 1) + 2 * found(name) + found(words_of(description))};
        })
        .filter(({score}) => score > 0)
        .sort((a, b) => b.score - a.score || a.position - b.position)
        .map(({operation}) => operation)].slice(0, max);
}

export interface Request {
    system: string;
    history: ChatMessage[];
    /** The recipe in YAML, with texts of at most `max_text` characters. */
    recipe: (max_text: number) => Promise<string>;
    /** The input of the recipe; undefined to leave it out. */
    input?: string;
    /** The names of the predicates at each step (e.g. "Input"), as `link/2`: no value is in them. */
    predicates?: [string, string[]][];
    /** There is an input, that the user does not send. */
    has_hidden_input?: boolean;
    /** Some lines of it are in the chat. */
    has_read?: boolean;
    /** The models that arrive to the assistant (the first 3 with their atoms); undefined if it was not reached, null if unknown. */
    models: string[][] | undefined | null;
    errors: string[];
    /** Documentation of operations that can help with the question. */
    help?: string[];
    /** In tokens: the context of the model and what is kept for the answer. */
    context_size: number;
    max_tokens: number;
    /** Less than 1 to try again with less, after the prompt did not fit. */
    scale?: number;
    /** The requests in an answer of the model, if they are sent as calls of tools. */
    calls_of?: (content: string) => ToolCall[];
}

// characters for each token: few in programs and facts, where a token is often a single symbol
const PROSE = 3.5;
const CODE = 1.8;

/** The messages for the model. `shortened`: something of the recipe or of the chat was left out. */
export async function request_messages({system, history, recipe, input, has_hidden_input = false, has_read = false, predicates = [], models, errors, help = [], context_size, max_tokens, scale = 1, calls_of}: Request) {
    const available = Math.max((context_size - Math.min(max_tokens, context_size / 2)) * scale - system.length / PROSE, 300);
    let shortened = false;

    // the last messages, in at most half of the room; the last one is always there
    const sent = history.filter(({content, error}) => content.trim() !== '' && !error);
    const kept = sent.slice(-1);
    let used = kept.reduce((sum, {content}) => sum + content.length / PROSE, 0);
    for (const message of sent.slice(0, -1).reverse()) {
        used += message.content.length / PROSE;
        if (used > available / 2) {
            shortened = true;
            break;
        }
        kept.unshift(message);
    }
    while (kept.length > 1 && kept[0].role === 'assistant') {
        kept.shift();
    }
    const last = kept.at(-1);
    const room = Math.max((available - Math.min(used, available / 2)) * CODE, 200);

    let yaml = '';
    let text_limit = 0;
    for (const max_text of [Infinity, 4000, 1500, 600, 250, 100]) {
        yaml = await recipe(max_text);
        if (yaml.length <= room * 0.4) {
            text_limit = max_text;
            break;
        }
        shortened = true;
    }
    yaml = shorten(yaml, room * 0.4);

    const parts = [...(input === undefined ? has_hidden_input ? [has_read ? '--- INPUT OF THE RECIPE ---\n(You have already read the lines that you asked: they are in this chat.)' : `--- INPUT OF THE RECIPE ---\n(There are facts in input, not shown to you: the first ingredient receives them. The names of the predicates are below: use them, do not guess others. Never write facts in the recipe in their place, not even as an example. Only if you cannot answer without them, request the lines of the input.)`] : [] : [`--- INPUT OF THE RECIPE ---\n${shorten(readable_input(input.trim()), room * 0.1) || '(empty)'}`]),
        `--- RECIPE ABOVE THE ASSISTANT (YAML) ---\n${yaml.trim() || '(no ingredients)'}`,
        ...(models === null ? [] : [models ? `--- MODELS ---\n${models_text(models, room * 0.1)}` : '--- MODELS ---\nThe recipe stopped before the assistant.'])];
    if (predicates.length > 0) {
        parts.push(`--- PREDICATES OF THE MODELS, AT EACH STEP ---\n${shorten(predicates.map(([step, names]) => `${step}: ${names.join(', ') || '(no atoms)'}`).join('\n'), room * 0.1)}`);
    }
    if (errors.length > 0) {
        parts.push(`--- ERRORS ---\n${shorten(errors.join('\n'), room * 0.1)}`);
    }
    if (help.length > 0) {
        parts.push(`--- OPERATIONS THAT MAY HELP ---\n${help.map(text => shorten(text.trim(), room * 0.35 / help.length)).join('\n\n')}`);
    }
    const first = kept.findLastIndex(({role, content}) => role === 'user' && !content.startsWith('SYSTEM:'));
    if (calls_of && first !== -1) {
        // The question is there once, with what is known. Repeated after each answer of ASP Chef, as below, qwen3.6 wonders why
        // the user asks it again, and its thoughts have no end: 10-30% of the times, and never with the tools (24 tries).
        return {shortened, text_limit, messages: [
            {role: 'system' as const, content: system},
            ...tool_messages(kept.map((message, i) => i === first
                ? {...message, content: `${parts.join('\n\n')}\n\n--- QUESTION ---\n${shorten(message.content, available * PROSE / 2)}`}
                : i === kept.length - 1 ? {...message, content: shorten(message.content, available * PROSE / 2)} : message), calls_of),
        ]};
    }
    // what ASP Chef gives to the model is not a question: the one of the user is repeated after it
    const question = last?.content.startsWith('SYSTEM:') ? sent.findLast(({role, content}) => role === 'user' && !content.startsWith('SYSTEM:'))?.content : undefined;
    const ending = !last ? '' : question === undefined
        ? `--- QUESTION ---\n${shorten(last.content, available * PROSE / 2)}`
        : `--- WHAT YOU ASKED TO ASP CHEF ---\n${shorten(last.content, available * PROSE / 2)}\n\n--- THE SAME QUESTION, TO ANSWER NOW ---\n${shorten(question, available * PROSE / 4)}`;
    return {
        shortened,
        /** The longest text of the recipe that was surely given as it is. */
        text_limit,
        messages: [
            {role: 'system' as const, content: system},
            ...kept.slice(0, -1).map(({role, content}) => ({role, content: without_thoughts(content)})),
            ...(last ? [{role: last.role, content: `${parts.join('\n\n')}\n\n${ending}`}] : []),
        ],
    };
}

function tool_messages(chat: ChatMessage[], calls_of: (content: string) => ToolCall[]): Pick<ChatMessage, 'role' | 'content'>[] {
    const messages = [];
    for (let i = 0; i < chat.length; i++) {
        const {role} = chat[i], content = without_thoughts(chat[i].content);
        const answer = role === 'assistant' && chat[i + 1]?.content.startsWith('SYSTEM:') ? chat[i + 1].content.replace(/^SYSTEM:\s*/, '') : undefined;
        const calls = answer === undefined ? [] : call_messages(calls_of(content), answer, i * 100);
        messages.push(...(calls.length > 0 ? calls : [{role, content: content.replace(/^SYSTEM:\s*/, '')}]));
        if (calls.length > 0) {
            i++;
        }
    }
    return messages;
}

export function without_thoughts(content: string): string {
    return content.replace(/<think>[\s\S]*?(<\/think>|$)/gi, '').trim();
}

export type ToolCall = {type: 'doc', operations: string[]} | {type: 'input', start: number, end: number} | {type: 'operations_list'}
    | {type: 'templates', search: string} | {type: 'template', names: string[]} | {type: 'run' | 'expand', program: string};

function split_request(answer: string): [string, string] {
    const text = without_thoughts(answer);
    const found = /@{1,2}ASP_CHEF_TOOL[ \t]*([^\n]*)/i.exec(text);
    return found ? [text.slice(0, found.index).trim(), found[1].replace(/@@STOP.*$/i, '').trim()] : [text, ''];
}

/** An answer without the requests that a model can add at its end. */
export function clean_answer(answer: string): string {
    const start = answer.search(/@{1,2}ASP_CHEF_TOOL(?![^]*<\/think>)/i);
    return start > 0 && without_thoughts(answer.slice(0, start)) !== '' ? answer.slice(0, start).trimEnd() : answer;
}

const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9@/&-]/g, '');

/**
 * What the model asks for, also if it is not written exactly as it was told (small models forget DOC, or add a few
 * words): `operations` are the known names, to give the right one for "select predicates".
 */
export function tool_call(answer: string, operations: string[]): ToolCall | null {
    const [before, request] = split_request(answer);
    if (!request || before.length > 150) {      // after an answer, it is only noise
        return null;
    }
    const lines = request.match(/^INPUT\s+(\d+)\s*-\s*(\d+)/i);
    if (lines) {
        const [start, end] = [Number(lines[1]), Number(lines[2])];
        return start >= 1 && end >= start ? {type: 'input', start, end} : null;
    }
    if (/^OPERATIONS\s+LIST/i.test(request)) {
        return {type: 'operations_list'};
    }
    const names = request.replace(/^DOC\b/i, '').split(',').map(name => name.replace(/[<>`"'*]/g, '').trim()).filter(name => name !== '');
    return names.length === 0 ? null : {
        type: 'doc',
        operations: [...new Set(names.map(name => known_operation(name, operations)))].slice(0, 3),
    };
}

/** The operation that is meant, also with other capital letters or quotes. */
export function known_operation(name: string, operations: string[]): string {
    return operations.find(operation => plain(operation) === plain(name)) ?? name;
}

/** Known operations with a word of `name`, for a name that does not exist. */
export function similar_operations(name: string, operations: string[]): string[] {
    const words = name.toLowerCase().split(/[^a-z0-9]+/).filter(word => word.length > 2);
    return operations.filter(operation => !operation.startsWith('@deprecated')
        && words.some(word => operation.toLowerCase().includes(word))).slice(0, 8);
}

/** The options in the documentation (JSON, see Recipe.operation_doc) as a list: a third of the characters. */
export function compact_options(documentation: string): string {
    return documentation.replace(/```json\n([\s\S]*?)\n```\s*$/, (block, json) => {
        try {
            const lines = (options: object, prefix = ''): string[] => Object.entries(options).flatMap(([name, option]) =>
                option && typeof option === 'object' && !('default' in option)
                    ? lines(option, `${prefix}${name}.`)
                    : [`- ${prefix}${name} (default ${shorten(JSON.stringify(option?.default) ?? 'none', 200)}): ${option?.description ?? ''}`]);
            return lines(JSON.parse(json) ?? {}).join('\n') || 'No options.';
        } catch {
            return block;
        }
    });
}
