// The search of operations and commands (Ctrl K).

/** What to show first, for a `query` in lower case: names that start with it, then those with a word that starts as its first one. */
function rank(name: string, query: string): number {
    const word = query.split(/\s+/)[0];
    return (name.startsWith('@deprecated') ? 10 : 0)
        + (name.startsWith(query) ? 0 : name.split(/[\s/]+/).some(part => part.startsWith(word)) ? 1 : 2);
}

/** The names found for `text` (also a regular expression), in the order of `search`: "Table" goes before "Meta Stable Models". */
export function best_first(names: string[], text: string): string[] {
    const query = text.trim().toLowerCase();
    return query === '' ? names : [...names].sort((a, b) => rank(a.toLowerCase(), query) - rank(b.toLowerCase(), query));
}

/** The items whose name has all the words of `text`: those that start with it first, then a word that starts with it. */
export function search<T>(items: T[], name_of: (item: T) => string, text: string): T[] {
    const query = text.trim().toLowerCase();
    const words = query.split(/\s+/);
    return items
        .map(item => ({item, name: name_of(item).toLowerCase()}))
        .filter(({name}) => words.every(word => name.includes(word)))
        .sort((a, b) => rank(a.name, query) - rank(b.name, query))    // stable: the order is kept
        .map(({item}) => item);
}

/** The first sentence of a documentation in Markdown, as plain text and without "The X operation". */
export function first_sentence(markdown: string): string {
    const text = markdown.trim().split(/\n\s*\n/)[0]
        .replace(/^The \*\*.+?\*\* (operation|ingredient) /, '')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/(?<!\w)__([^_]*\s[^_]*)__/g, '$1')     // bold, not predicates as __base64__
        .replace(/(?<!\w)_([^_]+)_(?!\w)/g, '$1')      // italic
        .replace(/[*`\\]/g, '')
        .replace(/\s+/g, ' ')
        .split(/\.(?:\s|$)/)[0];
    return text.charAt(0).toUpperCase() + text.slice(1);
}
