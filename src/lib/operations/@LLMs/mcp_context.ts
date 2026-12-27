// The commands of the MCP server of @LLMs/MCP AI Assistant can touch only the ingredients of its context: the indexes
// they give (relative to the context, and written by a language model) are checked here. No UI.

/** Whether the server runs on this computer: others are used only if the user agrees (the URL is given by the recipe). */
export function is_local_server(url: string): boolean {
    try {
        const { protocol, hostname } = new URL(url);
        return ['http:', 'https:'].includes(protocol) &&
            (hostname === 'localhost' || hostname === '[::1]' || /^127(\.\d+){3}$/.test(hostname));
    } catch {
        return false;
    }
}

/** Whether `index` is the one of an ingredient of a context of `size` ingredients. */
export function in_context(index: unknown, size: number): index is number {
    return Number.isInteger(index) && (index as number) >= 0 && (index as number) < size;
}

/** Where to add an ingredient, at most at the end of the context (the default); null if the index is not valid. */
export function insertion_index(index: unknown, size: number): number | null {
    if (index === undefined || index === null) {
        return size;
    }
    return Number.isInteger(index) && (index as number) >= 0 ? Math.min(index as number, size) : null;
}

/**
 * How many ingredients to remove from `index`, never beyond the context; null if the arguments are not valid.
 * `how_many` is 0, or missing, for all those up to the end of the context.
 */
export function removal_count(index: unknown, how_many: unknown, size: number): number | null {
    const requested = how_many ?? 0;
    if (!in_context(index, size) || !Number.isInteger(requested) || (requested as number) < 0) {
        return null;
    }
    return requested === 0 ? size - index : Math.min(requested as number, size - index);
}

/** Where the context starts: after the last ingredient that was before it when the connection started (`outside`: their ids). */
export function context_start(ids: string[], connector: number, outside: Set<string>): number {
    for (let index = connector - 1; index >= 0; index--) {
        if (outside.has(ids[index])) {
            return index + 1;
        }
    }
    return 0;
}

/**
 * What is wrong in the options for an ingredient, for the language model that wrote them; undefined if nothing.
 * `defaults`: all the options of the operation; `current`: those that the ingredient already has.
 */
export function options_problem(operation: string, options: unknown, defaults: Record<string, unknown>, current: Record<string, unknown> = {}): string | undefined {
    if (options === undefined || options === null) {
        return undefined;
    }
    if (typeof options !== 'object' || Array.isArray(options)) {
        return 'the options must be an object';
    }
    const problems = Object.entries(options).flatMap(([name, value]) => {
        if (name === 'on_error' || (name in current && !(name in defaults))) {
            return [];
        }
        if (!Object.hasOwn(defaults, name)) {
            return [`${operation} has no option "${name}"`];
        }
        const wanted = typeof defaults[name];
        const wrong = wanted === 'boolean' ? typeof value !== 'boolean' :
            wanted === 'number' ? value === '' || value === null || !['number', 'string'].includes(typeof value) || !Number.isFinite(Number(value)) :
            wanted === 'string' && typeof value === 'object';
        return wrong ? [`the option "${name}" of ${operation} must be a ${wanted}`] : [];
    });
    return problems.length === 0 ? undefined : `${problems.join('; ')}. Its options are: ${Object.keys(defaults).join(', ')}`;
}

/** Known operations with a word of `name`, for a name that does not exist. */
export function similar_operations(name: string, operations: string[]): string[] {
    const words = name.toLowerCase().split(/[^a-z0-9]+/).filter(word => word.length > 2);
    return operations.filter(operation => !operation.startsWith('@deprecated')
        && words.some(word => operation.toLowerCase().includes(word))).slice(0, 8);
}
