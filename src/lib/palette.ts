// The search of operations and commands (Ctrl K).

/** The items whose name has all the words of `text`: those that start with it first, then a word that starts with it. */
export function search<T>(items: T[], name_of: (item: T) => string, text: string): T[] {
    const query = text.trim().toLowerCase();
    const words = query.split(/\s+/);
    const rank = (name: string) => (name.startsWith('@deprecated') ? 10 : 0)
        + (name.startsWith(query) ? 0 : name.split(/[\s/]+/).some(word => word.startsWith(words[0])) ? 1 : 2);
    return items
        .map(item => ({item, name: name_of(item).toLowerCase()}))
        .filter(({name}) => words.every(word => name.includes(word)))
        .sort((a, b) => rank(a.name) - rank(b.name))    // stable: the order is kept
        .map(({item}) => item);
}

/** The first sentence of a documentation in Markdown, as plain text and without "The X operation". */
export function first_sentence(markdown: string): string {
    const text = markdown.trim().split(/\n\s*\n/)[0]
        .replace(/^The \*\*.+?\*\* (operation|ingredient) /, '')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/(?<!\w)__([^_]*\s[^_]*)__/g, '$1')     // bold, not predicates as __base64__
        .replace(/[*`\\]/g, '')
        .replace(/\s+/g, ' ')
        .split(/\.(?:\s|$)/)[0];
    return text.charAt(0).toUpperCase() + text.slice(1);
}
