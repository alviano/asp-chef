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
