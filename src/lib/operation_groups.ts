// The groups of the operations, in the list and in Ctrl K. An operation without a group is in "Others": operation_groups.test.ts
// fails for those of the app.
import {settings} from "$lib/state.svelte";

interface Group {
    id: string;
    title: string;
    words?: string[];           // of the title, enough to find the group
    operations?: string[];      // in the order they are shown
    prefix?: RegExp;            // or by name, in the usual order
}

export interface Section {
    id: string;
    title: string;
    operations: string[];
    open: boolean;
}

const OTHERS = 'others';

export const GROUPS: Group[] = [
    {id: 'yours', title: 'Yours', words: ['yours'], prefix: /^&/},      // registered by the user
    {id: 'solve', title: 'Solve', words: ['solve'], operations: [
        'Search Models', 'Optimize', 'Union', 'Intersection', 'MiniZinc', '@preview/SWI Prolog', 'Server']},
    {id: 'solver', title: 'Solver settings', words: ['solver', 'settings'], operations: [
        'Set Configuration', 'Set Timeout', 'Set Optimization Strategy', 'Set SAT Preprocessing', 'Set Transformation of Extended Rules']},
    {id: 'programs', title: 'Programs and Lua', words: ['programs', 'lua'], operations: [
        'Lua @-terms', 'Introspection Terms', 'Meta Stable Models', 'Meta Classical Models',
        'Meta Supported Models', 'Meta Here and There Models', 'Reify Program', 'Unreify Program', 'Pack Program', 'Predicate to Constants']},
    {id: 'atoms', title: 'Atoms', words: ['atoms'], operations: [
        'Select Predicates', 'Filter', 'Show', 'Project Argument', 'Index', 'Sort Canonical', 'Sort by Predicate or Argument',
        'Extensional Relation', 'Transitive Closure', 'Symmetric Closure', 'Wrap', 'Unwrap']},
    {id: 'models', title: 'Models', words: ['models'], operations: [
        'Select Model', 'Merge', 'Split', 'Input Union', 'Input Intersection', 'Unique', 'Unique Consecutive', 'Remove Empty Models',
        'Reverse Models', 'Sort Models Canonically', 'Sort by Increasing Size', 'Sort by Decreasing Size', 'Clear', 'Store', 'Restore']},
    {id: 'data', title: 'Text and data', words: ['data'], operations: [
        'Encode', 'Encode Input', 'Decode Input', 'Extract Facts', 'Regex Substitution', 'Expand Mustache Queries', 'JSON Path',
        'JSON Path Plus', 'Parse CSV', 'Generate CSV']},
    {id: 'web', title: 'Load from the web', words: ['web'], operations: ['GitHub', 'List GitHub', 'npm', 'List npm', 'HackMD']},
    {id: 'charts', title: 'Charts and graphs', words: ['charts', 'graphs'], operations: [
        'Graph', 'Chart.js', 'Billboard.js', 'Vega', 'TreeSpider', 'Fabric.js', '@vis.js/Graph2d', '@vis.js/Graph3d', '@vis.js/Network',
        '@vis.js/Timeline']},
    {id: 'output', title: 'Tables, text and forms', words: ['tables', 'forms'], operations: [
        'Table', 'Tabulator', 'Output', 'Output Encoded Content', 'Markdown', 'SurveyJS', 'Slider', 'Open URLs', '@preview/Image Capture',
        'Confetti.js']},
    {id: 'recipe-tools', title: 'Recipe tools', operations: [
        'Javascript', '@preview/Python', 'Recipe', 'Keybinding', 'Timer', 'Invalidate Cache', 'Set HTTP Cache Policy', 'Interceptor', 'Operations', 'Nop',
        'Documentation', '@config/Register Javascript', '@config/Unregister Javascript', '@config/Register Python',
        '@config/Unregister Python', '@config/Register Recipes',
        '@config/Unregister Recipes']},
    {id: 'ai', title: 'AI', words: ['ai'], prefix: /^@LLMs\/|^@preview\/@(LLMs|ComfyUI)\// },
    {id: 'dumbo', title: '@dumbo', prefix: /^@dumbo\//},
    {id: 'dtdl', title: '@DTDL', prefix: /^@DTDL\//},
    {id: 'opa', title: '@opa', prefix: /^@opa\//},
    {id: OTHERS, title: 'Others'},
    {id: 'deprecated', title: '@deprecated', prefix: /^@deprecated\//},
];

const by_operation = new Map(GROUPS.flatMap(({id, operations}) => (operations ?? []).map(name => [name, id])));

export function group_of(operation: string): string {
    return by_operation.get(operation) ?? GROUPS.find(({prefix}) => prefix?.test(operation))?.id ?? OTHERS;
}

/** All of `names`, by group. Without the groups that have none. */
export function group_operations(names: string[], open: string[]): Section[] {
    const members = new Map<string, string[]>();
    for (const name of names) {
        const id = group_of(name);
        members.set(id, [...members.get(id) ?? [], name]);
    }
    return GROUPS.filter(({id}) => members.has(id)).map(({id, title, operations}) => {
        const found = members.get(id);
        return {
            id, title,
            operations: operations ? operations.filter(name => found.includes(name)) : found,
            open: open.includes(id),
        };
    });
}

/** The groups that `text` names ("charts", "Load from"), without the operations already found by their own name. */
export function groups_named(names: string[], text: string, found: string[]): Section[] {
    const query = text.trim().toLowerCase();
    const named = GROUPS.filter(({title, words}) => words?.includes(query)
        || title.toLowerCase() === query || (query.includes(' ') && title.toLowerCase().startsWith(query))).map(({id}) => id);
    if (named.length === 0) {
        return [];
    }
    return group_operations(names.filter(name => !found.includes(name)), named).filter(({open}) => open);
}

/** What to show for a text: the operations `found` by name, then the groups it names; a deprecated one is not what they want. */
export function found_sections(found: string[], named: Section[], title = ''): Section[] {
    const last = named.length > 0 ? found.filter(name => group_of(name) === 'deprecated') : [];
    return [
        {id: 'found', title, operations: found.filter(name => !last.includes(name)), open: true},
        ...named,
        {id: 'last', title: '@deprecated', operations: last, open: true},
    ].filter(({operations}) => operations.length > 0);
}

/** What was saved can be anything. */
export function open_groups(): string[] {
    const saved: unknown = settings.open_groups;
    return Array.isArray(saved) ? saved.filter(id => typeof id === 'string') : ['solve'];
}

/** Opens a group, or closes it: in the list and in Ctrl K. */
export function toggle_group(id: string) {
    const open = open_groups();
    settings.open_groups = open.includes(id) ? open.filter(other => other !== id) : [...open, id];
}
