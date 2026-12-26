// The text replacing a Mustache query: how each predicate in its answer is printed.
import orderBy from 'lodash/orderBy';
import { Base64 } from 'js-base64';
import { JSONPath } from 'jsonpath-plus';
import { type Atom, type Model, parse_atom } from '$lib/core/atoms';
import { hide_queries } from './mustache_syntax';

type Notify = (message: string) => void;

interface Style {
    prefix: string;
    suffix: string;
    separator: string;
    term_separator: string;
}

const ESCAPED = { n: '\n', r: '\r', t: '\t', '"': '"', '\\': '\\' };

function unescape(text: string): string {
    return text.replace(/\\([nrt"\\])/g, (_, char) => ESCAPED[char]);
}

function text_of(term: Atom): string {
    return term.string !== undefined ? unescape(term.string) : term.str;
}

const wrong_terms = () => new Error('wrong number of terms');

function terms_of(atom: Atom): Atom[] {
    return atom.terms ?? [];
}

/** The fact `predicate(value).` for a value in a JSON: the value is a string, if it is not a term of ASP. */
function json_fact(predicate: string, value: unknown): string {
    const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
    try {
        parse_atom(`${predicate}(${text})`);
        return `${predicate}(${text}).`;
    } catch {
        const string = text.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n');
        return `${predicate}("${string}").`;
    }
}


// ---- trees: tree(ID, node(NODE, TEXT)), tree(ID, link(PARENT, CHILD)), tree(ID, root(NODE), OPTIONS...) and
// ---- tree(ID, OPTIONS...), whose options are for all the roots of the tree

interface TreeOptions { root?: string, children_on?: string, separator?: string }

/** The options in tree(ID, OPTIONS...). */
function tree_options(atom: Atom): TreeOptions {
    const res: TreeOptions = {};
    for (const option of terms_of(atom).slice(1)) {
        const value = option.terms?.length === 1 ? option.terms[0] : undefined;
        if (value && option.functor === 'root') {
            res.root = value.str;
        } else if (value?.string !== undefined && (option.functor === 'children_on' || option.functor === 'separator')) {
            res[option.functor] = value.string;
        } else {
            throw new Error(`unexpected ${option.str}`);
        }
    }
    return res;
}

class Tree {
    private nodes = new Map<string, string>();
    private links = new Map<string, string[]>();
    private options: TreeOptions = {};

    /** Add what an atom tells about the tree. */
    add(atom: Atom) {
        const term = terms_of(atom)[1];
        const [first, second] = term?.terms ?? [];
        if (term?.terms?.length === 2 && term.functor === 'node') {
            this.nodes.set(first.str, second.string ?? second.str);
        } else if (term?.terms?.length === 2 && term.functor === 'link') {
            this.links.set(first.str, [...this.links.get(first.str) ?? [], second.str]);
        } else {
            this.options = { ...this.options, ...tree_options(atom) };
        }
    }

    render(options: TreeOptions): string {
        const { root, children_on, separator } = { children_on: '{CHILDREN}', separator: ', ', ...this.options, ...options };
        const path = new Set<string>();
        const render = (node: string): string => {
            const text = this.nodes.get(node);
            if (text === undefined) throw new Error(`the tree has no node ${node}`);
            if (path.has(node)) throw new Error(`the tree has a cycle on ${node}`);
            path.add(node);
            const children = (this.links.get(node) ?? []).map(render).join(separator);
            path.delete(node);
            return text.replace(children_on, () => children);
        };
        return render(root);
    }
}

/** The trees of the answer, and the atoms that print something (for trees, those with a root). */
function extract_trees(atoms: Model, notify: Notify): { trees: Map<string, Tree>, printed: Model } {
    const trees = new Map<string, Tree>();
    const printed = atoms.filter(atom => {
        if (atom.predicate !== 'tree') return true;
        const id = terms_of(atom)[0]?.str;
        const tree = trees.get(id) ?? new Tree();
        try {
            if (id === undefined) throw wrong_terms();
            tree.add(atom);
        } catch (error) {
            notify(`Invalid atom: ${atom.str}: ${error.message}`);
            return false;
        }
        trees.set(id, tree);
        return terms_of(atom).slice(1).some(term => term.functor === 'root');
    });
    return { trees, printed };
}


// ---- how atoms are printed: each function gives the strings to join with the separator

type Printer = (atom: Atom, style: Style, trees: Map<string, Tree>) => string[];

/** The terms of an atom, with prefix and suffix. */
function line(atom: Atom, { prefix, suffix, term_separator }: Style, format = text_of): string {
    return prefix + terms_of(atom).map(format).join(term_separator) + suffix;
}

const image: Printer = (atom, style) => {
    if (terms_of(atom).length !== 1) throw wrong_terms();
    return [`${style.prefix}![](data:image/${atom.predicate};base64,${text_of(atom.terms[0])})${style.suffix}`];
};

const ALIGNMENTS = { center: ':-:', right: '-:' };

const PRINTERS: Record<string, Printer> = {
    '': (atom, style) => [line(atom, style)],
    base64: (atom, style) => [line(atom, style, term => hide_queries(Base64.decode(text_of(term))))],
    ul: (atom, style) => [`- ${line(atom, style)}`],
    ol: (atom, style) => [`1. ${line(atom, style)}`],
    png: image,
    gif: image,
    jpeg: image,
    qrcode: (atom, { prefix, suffix }) => {
        if (terms_of(atom).length !== 1) throw wrong_terms();
        return [`${prefix}[${text_of(atom.terms[0])}](qrcode)${suffix}`];
    },
    th: (atom) => {
        const terms = terms_of(atom);
        return [
            `|${terms.map(term => text_of(term.terms?.[0] ?? term)).join('|')}|`,
            `|${terms.map(term => term.terms === undefined ? ':-' : ALIGNMENTS[term.functor] ?? '-').join('|')}|`,
        ];
    },
    tr: (atom) => [`|${terms_of(atom).map(text_of).join('|')}|`],
    tree: (atom, { prefix, suffix }, trees) => [prefix + trees.get(atom.terms[0].str).render(tree_options(atom)) + suffix],
    json: (atom) => {
        const terms = terms_of(atom);
        if (terms.length !== 2 && terms.length !== 3) throw wrong_terms();
        const [base64, path, predicate] = terms;
        const json = JSON.parse(Base64.decode(base64.string));
        const matches = (JSONPath({ path: path.string, json }) as unknown[]).flat();    // the elements of the arrays that match
        return matches.map(match => hide_queries(predicate ? json_fact(predicate.str, match)
            : typeof match === 'object' ? JSON.stringify(match) : String(match)));
    },
};

/** The table of the atoms matrix(ROW, COLUMN, VALUE...): row 0 is the header, columns start from 1. */
function render_matrix(atoms: Model, style: Style, notify: Notify): string {
    const matrix: string[][] = [];
    for (const atom of atoms) {
        const [row, column] = terms_of(atom).map(term => term.number);
        if (terms_of(atom).length < 3 || !(row >= 0) || !(column >= 1)) {
            notify(`Wrong terms: ${atom.str}`);
            continue;
        }
        while (matrix.length <= row) matrix.push([]);
        for (const cells of [matrix[row], matrix[0]]) {
            while (cells.length < column) cells.push('');
        }
        matrix[row][column - 1] = line({ ...atom, terms: atom.terms.slice(2) }, style);
    }
    return matrix.map((cells, row) => `|${cells.join('|')}|` + (row === 0 ? `\n|${cells.map(() => '-').join('|')}|` : ''))
        .join('\n');
}


// ---- the answer

/** The value of prefix/1, suffix/1... */
function string_argument(atom: Atom, notify: Notify): string | undefined {
    if (atom.terms?.length !== 1) {
        notify(`Wrong number of terms: ${atom.str}`);
    } else if (atom.terms[0].string === undefined) {
        notify(`Wrong argument: ${atom.str}`);
    } else {
        return unescape(atom.terms[0].string);
    }
}

/** A term alone is printed as a tuple. */
function as_tuple(term: Atom): Atom {
    return term.functor === undefined && term.predicate === undefined ? { str: term.str, functor: '', terms: [term] } : term;
}

function is_printed(predicate: string): boolean {
    return predicate === 'matrix' || Object.hasOwn(PRINTERS, predicate);
}

/** What show(TERM, ...) prints. */
function shown(atom: Atom): Atom | undefined {
    if (!atom.terms?.length) return undefined;
    const term = as_tuple(atom.terms[0]);
    if (term.functor === '') return term;
    return is_printed(term.functor) ? { ...term, predicate: term.functor } : undefined;
}

function sort_atoms(atoms: Model, by: number[]): Model {
    return orderBy(atoms, by.map(position => (atom: Atom) => {
        const term = atom.terms?.[Math.abs(position) - 1];
        return term?.number ?? term?.str;
    }), by.map(position => position > 0 ? 'asc' : 'desc'));
}

/** The text of the answer to a query: `notify` is told what is wrong, and not printed. */
export function render_answer(answer: Model, notify: Notify): string {
    const style: Style = { prefix: '', suffix: '', separator: '\n', term_separator: ', ' };
    const sorts: number[][] = [];
    let atoms: Model = [];
    for (const atom of answer.map(as_tuple)) {
        const { predicate } = atom;
        if (atom.functor === '' || predicate === 'show' || (predicate && is_printed(predicate))) {
            atoms.push(atom);
        } else if (predicate && Object.hasOwn(style, predicate)) {
            style[predicate] = string_argument(atom, notify) ?? style[predicate];
        } else if (predicate === 'sort') {
            const positions = terms_of(atom).map(term => term.number);
            if (positions.length === 0 || positions.some(position => !position)) {
                notify(`Wrong terms: ${atom.str}`);
            } else {
                sorts.push(positions);
            }
        } else {
            notify(`Unknown predicate: ${predicate ?? atom.functor} - Should you try (TERM,)?`);
        }
    }
    for (const by of sorts) {
        atoms = sort_atoms(atoms, by);
    }
    atoms = atoms.flatMap(atom => {
        const res = atom.predicate === 'show' ? shown(atom) : atom;
        if (res === undefined) notify(`Invalid atom: ${atom.str}`);
        return res ?? [];
    });

    const { trees, printed } = extract_trees(atoms, notify);
    // the header of a table is before its rows, and both are before what cannot be in a table
    const order = { th: 0, tr: 1 };
    const res = orderBy(printed.filter(atom => atom.predicate !== 'matrix'), [atom => order[atom.predicate]]).flatMap(atom => {
        try {
            return PRINTERS[atom.functor === '' ? '' : atom.predicate](atom, style, trees);
        } catch (error) {
            notify(`Invalid atom: ${atom.str}: ${error.message}`);
            return [];
        }
    });
    const matrix = printed.filter(atom => atom.predicate === 'matrix');
    if (matrix.length > 0) {
        res.push(render_matrix(matrix, style, notify));
    }
    return res.join(style.separator);
}
