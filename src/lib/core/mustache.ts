// The Mustache queries of ASP Chef ({{ ... }} in Markdown, charts, prompts, ...): each query is answered by clingo
// on the atoms of a model. Moved from utils.ts (no UI): the code is unchanged, the environment is injected.
import { default as peg } from 'pegjs';
import _ from 'lodash';
import { Base64 } from 'js-base64';
import { JSONPath } from 'jsonpath-plus';
import { type Model, parse_atoms } from '$lib/core/atoms';
import type { Clingo } from '$lib/core/operation';

const MUSTACHE_GRAMMAR = `
Start
  = content:Content* { return { type: "Program", body: content } }

Content
  = MustacheReset
  / MustachePersistent
  / FString
  / MultilineString
  / MustacheExpression
  / MustacheQuery
  / LiteralContent
  
MustacheReset
  = "{{-}}" { return { type: "Reset" } }

MustachePersistent
  = "{{" mode:[*+] asp:AspContent "}}" { 
      return { type: "Persistent", mode: mode, code: asp } 
  }

MustacheExpression
  = "{{=" left:MustacheTerms ":"? right:AspContent? "}}" { 
      return { type: "Expression", terms: left, code: right } 
  }

MustacheQuery
  = "{{" asp:AspContent "}}" { 
      return { type: "Query", code: asp } 
  }

MustacheTerms
  = parts:(FString / MultilineString / MustacheExpression / QuotedString / TermText)* { return parts }

AspContent
  = parts:(FString / MultilineString / MustacheExpression / AspText)* { return parts }

QuotedString
  = val:$('"' ('\\\\' . / !'"' .)* '"') { return { type: "Text", value: val } }
  / val:$("'" ('\\\\' . / !"'" .)* "'") { return { type: "Text", value: val } }

TermText
  = val:$( (!":" !"}}" !"{{" !'"' !"'" .)+ ) { return { type: "Text", value: val } }

AspText
  = val:$( (!"}}" !"{{" .)+ ) { return { type: "Text", value: val } }

FString
  = '{{f"' parts:FStringBody '"}}'  { return { type: "FString", parts: parts } }

FStringBody
  = parts:(FStringInterpolation / FStringLiteral / FString)* { return parts }

FStringInterpolation
  = "\${" v:VarName fmt:FormatSpecifier? "}" {
      return { type: "Variable", name: v, format: fmt || "%s" }
  }

FStringLiteral
  = val:$( (!"\${" !'"}}' !'{{f"' .)+ ) { return { type: "Literal", value: val } }

VarName 
  = name:$([^:}]+) { return name.trim() }

FormatSpecifier 
  = ":" fmt:$([%a-zA-Z0-9.]+) { return fmt }

MultilineString
  = '{{"' val:$( (!'"}}'  .)* ) '"}}'  { return { type: "MultilineString", value: val } }

LiteralContent
  = val:$( (!"{{" .)+ ) { return { type: "Text", value: val } }
`;

// generated on first use: recipes without Mustache queries don't need it
let mustache_parser = null;
function MUSTACHE_PARSER() {
    mustache_parser ??= peg.generate(MUSTACHE_GRAMMAR);
    return mustache_parser;
}

export class MustacheEngine {
    constructor(
        private clingo: Pick<Clingo, 'search_models'>,
        private notify: (message: string) => void,
    ) {}

    check_one_term_string(atom, index) {
        if (!atom.terms || atom.terms.length !== 1) {
            this.notify(`Wrong number of terms in #${index}: ${atom.str}`);
            return false;
        } else if (atom.terms[0].string === undefined) {
            this.notify(`Wrong argument in #${index}: ${atom.str}`);
            return false;
        } else {
            return true;
        }
    }

    async expand_mustache_queries(part, message, index, multistage = false) {
        if (!multistage) return this.__process_mustache(part, message, index);

        let current = message,
            previous;
        do {
            previous = current;
            current = await this.__process_mustache(part, current, index);
        } while (current !== previous);
        return current;
    }

    async __process_mustache(part, message, index) {
        let ast;
        try {
            ast = MUSTACHE_PARSER().parse(message);
        } catch (e) {
            throw new Error(`#${index}. Parse Error: ${e.message}`);
        }

        let buffer = [];
        const persistent_atoms = [];

        for (const node of ast.body) {
            if (['Text', 'Literal', 'MultilineString', 'FString'].includes(node.type)) {
                buffer.push(this.__node_to_string(node));
                continue;
            }

            if (node.type === 'Reset') {
                persistent_atoms.length = 0;
                continue;
            }

            const code = this.__reconstruct_code(node.code || node.terms);
            const program = this.__build_asp_program(part, node, code);
            const models = await this.clingo.search_models(program, 1, true, true);

            if (models.length !== 1)
                throw Error(`#${index}. Expected 1 model, found ${models.length}`);

            if (node.type === 'Persistent') {
                persistent_atoms.push(...models[0]);
            } else {
                const context = [...persistent_atoms, ...models[0]];
                buffer.push(this.markdown_process_match(part, context, index));
            }
        }
        return buffer.join('');
    }

    __node_to_string(node) {
        if (node.type === 'FString') return this.__process_fstring(node);
        if (node.type === 'MultilineString') return `"${this.__escape_string(node.value)}"`;
        if (node.type === 'Expression')
            return this.__reconstruct_code(node.terms).replaceAll('"', '');
        return node.value;
    }

    __reconstruct_code(parts) {
        if (!parts) return '';
        return parts.map((p) => this.__node_to_string(p)).join('');
    }

    __escape_string(str) {
        return str.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n');
    }

    __process_fstring(node) {
        let format_string = '';
        const args = [];

        for (const part of node.parts) {
            switch (part.type) {
                case 'Literal':
                    format_string += this.__escape_string(part.value);
                    break;

                case 'Variable':
                    format_string += part.format;
                    args.push(`, ${part.name}`);
                    break;

                case 'FString':
                    format_string += '%s';

                    const raw_source = this.__reconstruct_fstring(part);
                    const safe_arg = this.__escape_string(raw_source);

                    args.push(`, "${safe_arg}"`);
                    break;
            }
        }

        return `@string_format("${format_string}"${args.join('')})`;
    }

    __reconstruct_fstring(node) {
        let raw_content = '';

        for (const p of node.parts) {
            if (p.type === 'Literal') {
                raw_content += p.value;
            } else if (p.type === 'Variable') {
                const fmt = p.format === '%s' ? '' : p.format;
                raw_content += `\${${p.name}${fmt}}`;
            } else if (p.type === 'FString') {
                raw_content += this.__reconstruct_fstring(p);
            }
        }

        return `{{f"${raw_content}"}}`;
    }

    __build_asp_program(part, node, code_str) {
        const base = part
            .map((a) => (a.predicate || a.functor ? `${a.str}.` : `__const__(${a.str}).`))
            .join('\n');
        let logic = '',
            show = '';

        switch (node.type) {
            case 'Expression':
                const terms = this.__reconstruct_code(node.terms).trim();

                if (node.code && node.code.length > 0) {
                    const body = this.__reconstruct_code(node.code).trim();
                    show = `#show ${terms} : ${body}.`;
                } else {
                    show = `#show ${terms}.`;
                }
                break;

            case 'Persistent':
                show = `#show ${code_str.trim()}.`;
                break;

            default:
                logic = code_str.trim();
        }

        return `${base}\n#show.\n${logic}\n${show}`;
    }

    markdown_process_match(part, query_answer, index) {
        const output_predicates = [
            'base64',
            'qrcode',
            'png',
            'gif',
            'jpeg',
            'th',
            'tr',
            'ol',
            'ul',
            'matrix',
            'tree',
            'json'
        ];

        let matrix = null;
        let separator = '\n';
        let term_separator = ', ';
        let prefix = '';
        let suffix = '';
        const sort = [];

        const replacement = [];
        let output_atoms = [];
        parse_atoms(query_answer).forEach((atom) => {
            if (atom.functor === undefined && atom.predicate === undefined) {
                atom.functor = '';
                atom.terms = [atom];
            }
            if (
                atom.functor === '' ||
                atom.predicate === 'show' ||
                output_predicates.includes(atom.predicate)
            ) {
                output_atoms.push(atom);
            } else if (atom.predicate === 'prefix') {
                if (this.check_one_term_string(atom, index)) {
                    prefix = this.replace_escaped_chars(atom.terms[0].string);
                }
            } else if (atom.predicate === 'suffix') {
                if (this.check_one_term_string(atom, index)) {
                    suffix = this.replace_escaped_chars(atom.terms[0].string);
                }
            } else if (atom.predicate === 'separator') {
                if (this.check_one_term_string(atom, index)) {
                    separator = this.replace_escaped_chars(atom.terms[0].string);
                }
            } else if (atom.predicate === 'term_separator') {
                if (this.check_one_term_string(atom, index)) {
                    term_separator = this.replace_escaped_chars(atom.terms[0].string);
                }
            } else if (atom.predicate === 'sort') {
                if (atom.terms.length === 0) {
                    this.notify(`Wrong number of terms in \#${index}: ${atom.str}`);
                } else if (
                    atom.terms.filter((term) => term.number === undefined || term.number === 0)
                        .length > 0
                ) {
                    this.notify(`Wrong term in \#${index}. Markdown: ${atom.str}`);
                } else {
                    sort.push(atom.terms.map((term) => term.number));
                }
            } else {
                this.notify(
                    `Unknown predicate in \#${index}: ${atom.predicate} - Should you try (TERM,)?`
                );
            }
        });
        sort.forEach((terms) => {
            const comparator = terms.map((sort_index) => {
                return (atom) => {
                    if (!atom.terms) {
                        return undefined;
                    }
                    const term = atom.terms[Math.abs(sort_index) - 1];
                    if (term === undefined) {
                        return undefined;
                    } else if (term.number !== undefined) {
                        return term.number;
                    } else {
                        return term.str;
                    }
                };
            });
            output_atoms = _.orderBy(
                output_atoms,
                comparator,
                terms.map((sort_index) => (sort_index > 0 ? 'asc' : 'desc'))
            );
        });

        // handle show atoms
        output_atoms = output_atoms.map((atom) => {
            if (atom.predicate !== 'show') {
                return atom;
            }
            if (atom.terms.length >= 1) {
                const term = atom.terms[0];
                if (term.functor === undefined) {
                    term.functor = '';
                    term.terms = [term];
                }
                if (term.functor === '' || output_atoms.includes(term.functor)) {
                    term.predicate = term.functor;
                    return term;
                }
            }
            this.notify(`Invalid atom in \#${index}: ${atom.str}`);
            return atom;
        });

        // handle tree atoms
        const trees = new Map();
        output_atoms = output_atoms.filter((atom) => {
            if (atom.predicate !== 'tree') {
                return true;
            }
            if (atom.terms.length === 0) {
                this.notify(`Invalid atom in \#${index}: ${atom.str}`);
                return false;
            }

            const tree_id = atom.terms[0].str;
            if (!trees.has(tree_id)) {
                trees.set(tree_id, {
                    nodes: {},
                    links: {},
                    root: null,
                    children_on: '{CHILDREN}',
                    separator: ', '
                });
            }
            if (atom.terms.length === 1) {
                return true;
            }

            const tree = trees.get(tree_id);

            let term = atom.terms[1];
            if (term.functor === 'node' && term.terms.length === 2) {
                tree.nodes[term.terms[0].str] = term.terms[1].string;
                return false;
            } else if (term.functor === 'link' && term.terms.length === 2) {
                if (!(term.terms[0].str in tree.links)) {
                    tree.links[term.terms[0].str] = [];
                }
                tree.links[term.terms[0].str].push(term.terms[1].str);
                return false;
            }
            for (let term_index = 1; term_index < atom.terms.length; term_index++) {
                term = atom.terms[term_index];
                if (term.functor === 'root' && term.terms.length === 1) {
                    tree.root = term.terms[0].str;
                } else if (term.functor === 'children_on' && term.terms.length === 1) {
                    tree.children_on = term.terms[0].string;
                } else if (term.functor === 'separator' && term.terms.length === 1) {
                    tree.separator = term.terms[0].string;
                } else {
                    this.notify(`Invalid atom in \#${index}: ${atom.str}`);
                    return false;
                }
            }
            return true;
        });

        // handle json atoms
        output_atoms = output_atoms.filter((atom) => {
            if (atom.predicate !== 'json') {
                return true;
            }
            if (atom.terms.length < 2) {
                this.notify(`Invalid atom in \#${index}: ${atom.str}`);
                return false;
            }

            return true;
        });

        // sort atoms
        output_atoms = _.orderBy(output_atoms, [
            (atom) => {
                if (atom.predicate === 'th') {
                    return 0;
                } else if (atom.predicate === 'tr') {
                    return 1;
                }
            }
        ]);

        output_atoms.forEach((atom) => {
            const terms = atom.terms.map((term) =>
                term.string !== undefined ? this.replace_escaped_chars(term.string) : term.str
            );
            if (atom.functor === '') {
                replacement.push(prefix + terms.join(term_separator) + suffix);
            } else if (atom.predicate === 'base64') {
                replacement.push(
                    `${prefix}${terms.map((term) => Base64.decode(term)).join(term_separator)}${suffix}`
                );
            } else if (atom.predicate === 'tree') {
                if (atom.terms.length >= 2 && atom.terms[1].functor === 'root') {
                    const tree = trees.get(atom.terms[0].str);

                    function tree_string(node: string) {
                        const res = tree.nodes[node];
                        const replacement =
                            !tree.links[node] || tree.links[node].length === 0
                                ? ''
                                : tree.links[node].map(tree_string).join(tree.separator);
                        return res.replace(tree.children_on, replacement);
                    }

                    replacement.push(`${prefix}${tree_string(tree.root)}${suffix}`);
                }
            } else if (atom.predicate === 'qrcode') {
                if (atom.terms.length !== 1) {
                    this.notify(`Wrong number of terms in #${index}. (Markdown?): ${atom.str}`);
                } else {
                    replacement.push(`${prefix}[${terms.join(term_separator)}](qrcode)${suffix}`);
                }
            } else if (atom.predicate === 'json') {
                if (atom.terms.length !== 2 && atom.terms.length !== 3) {
                    this.notify(`Wrong number of terms in #${index}. (Markdown?): ${atom.str}`);
                } else {
                    try {
                        const json_objects = JSON.parse(Base64.decode(atom.terms[0].string));
                        const result = JSONPath({
                            path: atom.terms[1].string,
                            json: json_objects
                        })[0];
                        const mapper =
                            atom.terms.length === 2
                                ? (res) => `${res}`
                                : (res) =>
                                      `${atom.terms[2].str}(${/^\p{Lu}/u.test(res) ? '"' + res.replaceAll('"', '\\"') + '"' : res}).`;
                        if (Array.isArray(result)) {
                            result.forEach((res) => replacement.push(mapper(res)));
                        } else {
                            replacement.push(mapper(result));
                        }
                    } catch (error) {
                        this.notify(
                            `Wrong terms in #${index}. (Markdown?): ${atom.str}\n${error}`
                        );
                    }
                }
            } else if (
                atom.predicate === 'png' ||
                atom.predicate === 'gif' ||
                atom.predicate === 'jpeg'
            ) {
                if (atom.terms.length !== 1) {
                    this.notify(`Wrong number of terms in #${index}. Markdown: ${atom.str}`);
                } else {
                    replacement.push(
                        `${prefix}![](data:image/${atom.predicate};base64,${terms.join(term_separator)})${suffix}`
                    );
                }
            } else if (atom.predicate === 'th') {
                replacement.push(
                    '|' +
                        atom.terms
                            .map((term, index) =>
                                term.terms === undefined
                                    ? terms[index]
                                    : term.terms[0].string !== undefined
                                      ? term.terms[0].string
                                      : term.terms[0].str
                            )
                            .join('|') +
                        '|'
                );
                replacement.push(
                    '|' +
                        atom.terms
                            .map((term) =>
                                term.terms === undefined
                                    ? ':-'
                                    : term.functor === 'center'
                                      ? ':-:'
                                      : term.functor === 'right'
                                        ? '-:'
                                        : '-'
                            )
                            .join('|') +
                        '|'
                );
            } else if (atom.predicate === 'tr') {
                replacement.push(`|${terms.join('|')}|`);
            } else if (atom.predicate === 'ul') {
                replacement.push(`- ${prefix}${terms.join(term_separator)}${suffix}`);
            } else if (atom.predicate === 'ol') {
                replacement.push(`1. ${prefix}${terms.join(term_separator)}${suffix}`);
            } else if (atom.predicate === 'matrix') {
                if (matrix === null) {
                    matrix = [];
                }
                if (atom.terms.length < 3) {
                    this.notify(`Wrong number of terms in #${index}. Markdown: ${atom.str}`);
                } else {
                    const row = atom.terms[0].number;
                    const col = atom.terms[1].number;
                    const value = prefix + terms.slice(2).join(term_separator) + suffix;

                    while (matrix.length <= row) {
                        matrix.push([]);
                    }
                    while (matrix[row].length < col) {
                        matrix[row].push('');
                    }
                    while (matrix[0].length < col) {
                        matrix[0].push('');
                    }

                    matrix[row][col - 1] = value;
                }
            }
        });
        if (matrix !== null) {
            replacement.push(
                matrix
                    .map((row, index) => {
                        let res = '|' + row.join('|') + '|';
                        if (index === 0) {
                            res += '\n|' + row.map(() => '-').join('|') + '|';
                        }
                        return res;
                    })
                    .join('\n')
            );
        }
        return replacement.join(separator);
    }

    replace_escaped_chars(str: string) {
        return str
            .replaceAll('\\n', '\n')
            .replaceAll('\\r', '\t')
            .replaceAll('\\t', '\t')
            .replaceAll('\\"', '"')
            .replaceAll('\\\\', '\\');
    }
}

/** Expand the Mustache queries in `message`, using the atoms of `part` (`index`: the ingredient, for messages). */
export function expand_mustache_queries(clingo: Pick<Clingo, 'search_models'>, notify: (message: string) => void,
                                        part: Model, message: string, index: number, multistage = false): Promise<string> {
    return new MustacheEngine(clingo, notify).expand_mustache_queries(part, message, index, multistage);
}
