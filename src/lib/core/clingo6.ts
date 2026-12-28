/**
 * A program written for clingo 5, for clingo 6: an anonymous variable in a negated atom, `not p(_)`, is now `not p(*)`.
 * Strings, comments and scripts do not change.
 */
export function to_clingo_6(program: string): string {
    // what is copied as it is, or a negation with the start of the arguments
    // (*? also in strings: a greedy loop remembers each character, and fails on a string of some MB)
    const token = /#script\b[\s\S]*?#end\b|%\*[\s\S]*?\*%|%.*|"(?:\\.|[^"\\])*?"|\bnot\s+-?_*[a-z][\w']*\s*\(|[()]|(?<![\w'])_(?![\w'])/g;
    let depth = 0;      // of the parentheses, inside a negated atom (0: outside)
    return program.replace(token, (text) => {
        if (depth === 0) {
            depth = text.startsWith('not') ? 1 : 0;
        } else if (text === '(' || text.startsWith('not')) {
            depth++;
        } else if (text === ')') {
            depth--;
        } else if (text === '_') {
            return '*';
        }
        return text;
    });
}

/** Can WebAssembly use 64-bit addresses here? It validates a module with only a memory of this kind. */
export const supports_64_bits = () => typeof WebAssembly === 'object' &&
    WebAssembly.validate(new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 5, 3, 1, 4, 1]));

/**
 * The costs in the JSON of clingo that numbers of JavaScript would change, as strings: 5.0 (it would be 5) and what has
 * too many digits. The strings of the program are not changed: there, quotes are escaped.
 */
export function costs_as_text(json: string): string {
    return json.replace(/("Costs"\s*:\s*)\[([^\]"]*)\]/g, (_, name, costs) => `${name}[${costs.replace(/-?\d+(?:\.\d+)?/g,
        (cost: string) => cost.includes('.') || !Number.isSafeInteger(Number(cost)) ? `"${cost}"` : cost)}]`);
}

/** The options of clingo 5 whose name is another in clingo 6. */
export function options_of_clingo_6(options: string[]): string[] {
    return options.map(option => option.replace(/^--output=(?=(text|reify|smodels)$)/, '--convert='));
}

/**
 * The facts of `--convert=reify` in the format of clingo 5: what is shown is `output(Symbol,LiteralTuple)`. In clingo 6
 * it is `outputAtom(Symbol,Atom)`, or `outputTerm(Symbol,Id)` and `output(Id,LiteralTuple)`.
 */
export function reified_as_in_clingo_5(facts: string[]): string[] {
    const tuples = new Map<string, string[]>();     // the literals of each literal tuple
    const heads = new Map<string, string[]>();      // the atoms of each atom tuple
    const terms = new Map<string, string>();
    const disjunctions: [string, string][] = [];
    for (const fact of facts) {
        const [, name, args] = /^(\w+)\((.*)\)\.?$/s.exec(fact) ?? [];
        if (name === 'literal_tuple' || name === 'atom_tuple') {
            const [id, element] = args.split(',');
            const elements = name === 'atom_tuple' ? heads : tuples;
            elements.set(id, [...elements.get(id) ?? [], ...(element === undefined ? [] : [element])]);
        } else if (name === 'outputTerm') {
            terms.set(args.slice(args.lastIndexOf(',') + 1), args.slice(0, args.lastIndexOf(',')));
        } else if (name === 'rule') {
            const [, head, body] = /^disjunction\((\d+)\),normal\((\d+)\)$/.exec(args) ?? [];
            if (head !== undefined) disjunctions.push([head, body]);
        }
    }
    const always_true = [...tuples].find(([, literals]) => literals.length === 0)?.[0];
    const true_atoms = new Set(disjunctions.filter(([head, body]) => body === always_true && heads.get(head)?.length === 1)
        .map(([head]) => heads.get(head)![0]));
    const tuple_of = new Map([...tuples].filter(([, literals]) => literals.length === 1).map(([id, [literal]]) => [literal, id]));

    return facts.flatMap((fact) => {
        const end = fact.endsWith('.') ? '.' : '';
        const [, name, symbol, id] = /^(outputAtom|output|outputTerm)\((.*),(\d+)\)\.?$/s.exec(fact) ?? [];
        if (name === 'outputTerm' || /^tag\(incremental\)\.?$/.test(fact)) {
            return [];
        } else if (name === 'output') {
            return [`output(${terms.get(symbol)},${id})${end}`];
        } else if (name === 'outputAtom') {
            const known = true_atoms.has(id) ? always_true : tuple_of.get(id);
            if (known !== undefined) {
                return [`output(${symbol},${known})${end}`];
            }
            const tuple = `${tuples.size}`;
            tuples.set(tuple, [id]);
            tuple_of.set(id, tuple);
            return [`literal_tuple(${tuple})${end}`, `literal_tuple(${tuple},${id})${end}`, `output(${symbol},${tuple})${end}`];
        }
        return [fact];
    });
}
