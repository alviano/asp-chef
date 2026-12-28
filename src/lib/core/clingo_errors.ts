/*
 * The errors of clingo, for who writes recipes. clingo reads a program made of the input, one atom per line, and of the
 * text of the ingredient: `<string>:57:3-4: error: ...` can be line 3 of the editor, or of the Encode above it. Here an
 * error is told with the ingredient, its line, the text there, and maybe a hint. No Svelte, no DOM.
 */

/** Some text that can be in a program, written by the user: an option of an ingredient, or the input of the recipe. */
export interface Source {
    /** The position of the ingredient in the recipe; undefined for the input. */
    index?: number;
    /** E.g., "#2. Encode"; empty for the ingredient with the error. */
    name: string;
    text: string;
}

/** Where an error is in a source: lines and columns start from 1, and `end_column` is after the last one. */
export interface ErrorPlace {
    index?: number;
    name: string;
    text: string;
    line: number;
    column: number;
    end_column: number;
}

/** An error of clingo (or, with `what`, of who reads some other text: "the JSON"), with its program; `places` are known after `explain`. */
export class ClingoFailure extends Error {
    readonly program: string;
    readonly what?: string;
    places: ErrorPlace[] = [];
    explained = false;

    constructor(message: string, program: string, what?: string) {
        super(message);
        this.program = program;
        this.what = what;
    }
}

/**
 * What clingo says of a program that it could run, e.g. `b(@f(1)).` without a function `f`. Not the predicates that are
 * in no rule head: they are common in recipes, where atoms may come from above or not.
 */
export function warnings_of(messages: string[], program: string): ClingoFailure[] {
    const res: string[] = [];
    for (const text of messages.join('\n').split('\n')) {
        if (POSITION.test(text)) {
            res.push(text);
        } else if (res.length > 0 && text.trim() !== '') {
            res[res.length - 1] += ` ${text.trim()}`;      // e.g., the term, after "operation undefined:"
        }
    }
    return [...new Set(res)].filter(text => /: info: /.test(text) && !/: info: undefined predicate /.test(text))
        .map(text => new ClingoFailure(text, program));
}

/** The options of the ingredients with some text (from the closest to `index`, going up), and the input. */
export function sources_of(recipe: {operation: string, options: Record<string, unknown>}[], index: number, input = ''): Source[] {
    const res: Source[] = [];
    for (let position = Math.min(index, recipe.length - 1); position >= 0; position--) {
        const {operation, options} = recipe[position];
        const name = position === index ? '' : `#${position + 1}. ${operation}`;
        Object.values(options ?? {}).filter((value): value is string => typeof value === 'string' && value.trim() !== '')
            .sort((a, b) => b.length - a.length)
            .forEach(text => res.push({index: position, name, text}));
    }
    return input.trim() === '' ? res : [...res, {name: 'the input', text: input}];
}

const lines_of = (text: string) => text.split('\n');
const count = (text: string, part: string) => text.split(part).length - 1;
/** Columns are characters for clingo, but some of them (emoji) are two in the strings of JavaScript. */
const offset = (line: string, column: number) => [...line].slice(0, column - 1).join('').length;

/** Where a position of the program is in the first source that has it for sure. */
function find_place(program: string, line: number, column: number, end_column: number, sources: Source[]): ErrorPlace | undefined {
    const lines = lines_of(program);
    const content = lines[line - 1] ?? '';
    const trimmed = content.trim();
    const start_of_line = lines.slice(0, line - 1).reduce((sum, text) => sum + text.length + 1, 0);
    const position = start_of_line + offset(content, column);
    const end = start_of_line + content.trimEnd().length;
    for (const {text, ...source} of sources) {
        // the text is in the program as it is, only once, and has the line until its end (not only a name that is there)
        const start = program.indexOf(text);
        if (start !== -1 && start <= position && end <= start + text.length && program.indexOf(text, start + 1) === -1) {
            const before = lines_of(program.slice(0, start));
            // a line of the source can start after something else
            const shift = before.length === line ? [...before[line - 1]].length : 0;
            return {...source, text, line: line - before.length + 1, column: column - shift, end_column: end_column - shift};
        }
        // or the program is a part of the text: one of the models of the input
        const part = trimmed === '' ? -1 : text.indexOf(program);
        if (part !== -1 && text.indexOf(program, part + 1) === -1) {
            const before = lines_of(text.slice(0, part));
            const shift = line === 1 ? [...before[before.length - 1]].length : 0;
            return {...source, text, line: line + before.length - 1, column: column + shift, end_column: end_column + shift};
        }
        // or the line is there, only once: e.g., the text has queries, which are a program each
        if (trimmed.length >= 3 && count(text, trimmed) === 1) {
            const before = lines_of(text.slice(0, text.indexOf(trimmed)));
            const shift = [...content].length - [...content.trimStart()].length - [...before[before.length - 1]].length;
            return {...source, text, line: before.length, column: column - shift, end_column: end_column - shift};
        }
    }
    return undefined;
}

/**
 * Where a line of a text is in the source with the queries that made it: the lines before the first query, and after the
 * last one, are the same.
 */
function find_place_around_queries(program: string, line: number, column: number, end_column: number, sources: Source[]): ErrorPlace | undefined {
    if (sources.some(({text}) => text.trim() !== '' && program.includes(text))) {
        return undefined;       // no queries
    }
    const lines = lines_of(program);
    let best = 1, res: ErrorPlace | undefined;
    for (const source of sources.filter(({text}) => text.includes('{{'))) {
        const its_lines = lines_of(source.text);
        const same = (i: number, j: number) => i >= 0 && j >= 0 && i < lines.length && lines[i] === its_lines[j];
        let first = 0, last = 0;
        while (same(first, first)) { first++; }
        while (first + last < Math.min(lines.length, its_lines.length) && same(lines.length - 1 - last, its_lines.length - 1 - last)) { last++; }
        const its_line = line <= first ? line : line > lines.length - last ? line + its_lines.length - lines.length : undefined;
        if (first + last > best && its_line !== undefined) {
            best = first + last;
            res = {...source, line: its_line, column, end_column};
        }
    }
    return res;
}

const LINE_LENGTH = 120;

/** The line with a mark under the columns; a long one is cut. */
function quote(line: string, column: number, end_column: number): string {
    const clean = line.replaceAll('\t', ' ');
    let characters = [...clean];
    let start = characters.length - [...clean.trimStart()].length;
    if (characters.length - start > LINE_LENGTH) {
        start = Math.max(start, column - 1 - LINE_LENGTH / 2);
        characters = characters.slice(0, start + LINE_LENGTH);
    }
    const mark = Math.max(0, column - 1 - start);
    const length = Math.min(Math.max(1, end_column - column), Math.max(1, characters.length - start - mark));
    return `    ${characters.slice(start).join('').trimEnd()}\n    ${' '.repeat(mark)}${'^'.repeat(length)}`;
}

/** The lines of the program say nothing to the user, unless it is all there is. */
function describe(place: ErrorPlace | undefined, line: number, column: number, sources: Source[], what?: string): string {
    if (place) {
        return `${place.name === '' ? 'Line' : `${place.name.replace(/^t/, 'T')}, line`} ${place.line}, column ${place.column}`;
    }
    if (what) {
        // the queries of a text change its lines
        return `In ${what}, ${sources.some(({text}) => text.includes('{{')) ? 'after its queries' : `line ${line}, column ${column}`}`;
    }
    return sources.length === 0 ? `Line ${line}` : 'In the program, with the atoms from above';
}

/** The text with strings and comments blanked, so that only code is matched; every character keeps its position. */
function only_code(text: string): string {
    return text.replace(/"(?:\\.|[^"\\\n])*"|%\*[\s\S]*?\*%|%.*/g, (part) => part.startsWith('"') ?
        `"${'_'.repeat(part.length - 2)}"` : part.replace(/[^\n]/g, ' '));
}

/**
 * What a `(` is, given the code before it and what the bracket around it is: `args` of an atom or a function (also
 * deeper in them), a `group` of conditions (or a tuple: they start in the same way), or a `term`, e.g. after `=`.
 */
function kind_of_bracket(bracket: string, before: string, around: string | undefined): string {
    if (bracket !== '(') {
        return bracket;
    }
    if (around === 'args' || around === 'term') {
        return around;
    }
    if (/(^|[^\w'@#])not\s*$/.test(before)) {
        return 'group';
    }
    return /(^|[^\w'#])[\w'][\w']*\s*$/.test(before) ? 'args' : /(^|:-|[,;:~({])\s*$/.test(before) ? 'group' : 'term';
}

/** The kind of the innermost bracket that is open at the end of the code, and that of the last one, if the code ends with `)`. */
function brackets_of(code: string): {open?: string, closed?: {kind: string, content: string}} {
    const stack: {kind: string, start: number}[] = [];
    let closed: {kind: string, content: string} | undefined;
    for (const {0: bracket, index} of code.matchAll(/[()[\]{}]/g)) {
        if ('([{'.includes(bracket)) {
            stack.push({kind: kind_of_bracket(bracket, code.slice(0, index), stack.at(-1)?.kind), start: index + 1});
        } else {
            const last = stack.pop();
            closed = last && {kind: last.kind, content: code.slice(last.start, index)};
        }
    }
    return {open: stack.at(-1)?.kind, closed: code.trimEnd().endsWith(')') ? closed : undefined};
}

/** Whether the code closes a bracket that was open before it. */
function closes(code: string): boolean {
    let depth = 0;
    return [...code].some(char => (depth += Number(char === '(') - Number(char === ')')) < 0);
}

/** The hint for a mistake in the syntax; `before` is the code of the program up to the error, `next` the rest of the line. */
function syntax_hint(problem: string, before: string, next: string): string | undefined {
    // the statement with the error: not after the `.` of `1..3` or `1.5`
    const statement = before.split(/(?<!\.)\.(?![.\d])/).at(-1)!;
    const in_body = /:[-~]/.test(statement);

    if (/\]\s*$/.test(before) && next.startsWith('.')) {
        const name = [...before.matchAll(/:~|#heuristic\b|#external\b/g)].at(-1)?.[0] ?? ':~';
        return `nothing follows the \`]\` of ${name === ':~' ? 'a weak constraint' : `\`${name}\``}: remove the final \`.\`.`;
    }
    if (next.startsWith('[') && /^\s*:~/.test(statement)) {
        return 'the body ends with a period, before the brackets: `:~ d(X). [X@1,X]`.';
    }
    if ((before.endsWith('\\') && next.startsWith('\\')) || (before.endsWith('/') && next.startsWith('/')) ||
        (/[\w')"]\s*$/.test(before) && /^mod\s+[\w@-]/.test(next))) {
        return 'the remainder is `X \\ 2`, with one backslash; the integer division is `X / 2`.';
    }

    const {open, closed} = brackets_of(statement);
    // `d(X) => e(X)` is meant as a rule, `X => Y` in a body as a comparison
    const reversed = /(^|[^<>=!:])=$/.test(before);
    if (reversed && (next.startsWith('<') || (next.startsWith('>') && (in_body || open !== undefined)))) {
        return 'it is written `<=` (and `>=`).';
    }
    if ((next.startsWith('>') && (reversed || /(^|[^:])-$/.test(before))) ||
        // in a head, "or" can be a disjunction: no hint, unless the rule is written with an arrow
        (/[\w')}"]\s*$/.test(before) && /^(and|or)\b(?!\()/i.test(next) && (in_body || /^and\b/i.test(next) || /[-=]>/.test(next)))) {
        return 'a rule is `head :- a, b.`: the commas mean "and"; for "or" write one rule per case.';
    }

    const comparison = /^(!?=|[<>])/.test(next), aggregate = /^#(count|sum\+?|min|max)(?!\w)/.test(next);
    const after_operator = /([+*/\\=<>^&?]|(^|[^:])-)\s*$/.test(before);
    if (aggregate && /<term>/.test(problem) && (after_operator || open === 'args' || open === 'term')) {
        return 'an aggregate is not a term: give its value to a variable, `M = #count { ... }, N = M+1`.';
    }
    // if the bracket is not closed, it is what is wrong: `b(X, X > 1.`
    if (comparison && open === 'args' && /'\)'/.test(problem) && closes(next)) {
        return 'a comparison cannot be an argument: write it on its own in the body.';
    }
    if (in_body && ((open === 'group' && (comparison || aggregate || /^not\b/.test(next))) ||
        // not of a tuple of variables or numbers
        (closed?.kind === 'group' && /<relation>/.test(problem) && /^[.,;:)}]/.test(next) && /(^|[^\w'@#])_*[a-z]/.test(closed.content)))) {
        return 'conditions are not written in parentheses: separate them with commas, and for "or" write one rule per case.';
    }
    return undefined;
}

/** What is probably wrong, if it is a common mistake. */
function hint(problem: string, lines: string[], line: number, column: number, where: (line: number) => string): string | undefined {
    const text = lines[line - 1] ?? '';
    const before = text.slice(0, offset(text, column));
    const next = text.slice(offset(text, column));
    if (/function not found/.test(problem)) {
        return 'functions are defined in `#script (lua)`, here or in an ingredient above, such as Lua @-terms.';
    }
    if (!/expected one of|syntax error, unexpected/.test(problem)) {
        return /unsafe variables/.test(problem) ? 'each variable of a rule has to be in an atom of its body that is not negated.' :
            /file not found/.test(problem) ? 'there are no files here: write the rules in an ingredient, or in an Encode.' : undefined;
    }
    if (/:\s*$/.test(before) && next.startsWith('=')) {
        return 'rules are written with `:-`.';
    }
    if (next.startsWith('(') && /(^|[^\w'@#])_*[A-Z][\w']*$/.test(before)) {
        return `\`${/_*[A-Z][\w']*$/.exec(before)![0]}\` is a variable: names of predicates and functions start with a lowercase letter.`;
    }
    const dot_expected = /syntax error/.test(problem) || /expected one of (?:.* )?'\.'(?: |$)/.test(problem);
    // at the beginning of a line, the mistake is probably a `.` that is missing above
    if (next.trim() !== '' && !(dot_expected && before.trim() === '')) {
        const code = only_code(lines.slice(0, line).join('\n'));
        const mistake = syntax_hint(problem, code.slice(0, code.length - next.length), code.slice(code.length - next.length));
        if (mistake !== undefined) {
            return mistake;
        }
    }
    if (dot_expected) {
        if (before.trim() !== '') {
            return next.trim() === '' ? `is the final \`.\` missing?` : undefined;
        }
        for (let above = line - 1; above > 0; above--) {
            const code = lines[above - 1].replace(/%.*$/, '').trim();
            if (code !== '') {
                return code.endsWith('.') ? undefined : `is the final \`.\` missing in ${where(above)}?`;
            }
        }
    }
    return undefined;
}

const WORDS: [RegExp, string][] = [
    [/<eof>/g, 'the end of the program'], [/<identifier>/g, 'a name'], [/<term>/g, 'a term'],
    [/<relation>/g, 'a comparison'], [/<aggregate-function>/g, '#sum'], [/<variable>/g, 'a variable'],
    [/<number>/g, 'a number'], [/<string>/g, 'a string'],
];

/** `file:line:column-end: ` at the beginning of a line; the end can be on another line. */
const POSITION = /^(?:\*\*\* ERROR: \(clingo\): )?(?:-|<string>|<stdin>|<block>):(\d+):(\d+)(?:-(?:(\d+):)?(\d+))?: (.*)$/;
const LUA_POSITION = /<lua>:(\d+): /;

/** The line of the program that is the given line of a script, if it is clear which script it is. */
function line_of_script(program: string, line: number, message: string): number | undefined {
    const scripts = [...program.matchAll(/#script\s*\(\s*lua\s*\)([\s\S]*?)#end\b/g)].map(match => {
        const start = match.index + match[0].indexOf(')') + 1;
        return {code: match[1], first: count(program.slice(0, start), '\n') + 1};
    }).filter(({code}) => lines_of(code).length >= line);
    const name = /error calling ([\w']+)/.exec(message)?.[1], near = /near '(.+)'/.exec(message)?.[1];
    const found = scripts.length <= 1 ? scripts : scripts.filter(({code}) =>
        name !== undefined ? new RegExp(`\\b${name}\\b\\s*(=\\s*function|\\()`).test(code) && new RegExp(`function\\s+${name}\\b|\\b${name}\\s*=`).test(code) :
        near !== undefined && lines_of(code)[line - 1].includes(near));
    return found.length === 1 ? found[0].first + line - 1 : undefined;
}

/** The line of the program where a function of Lua is defined, if there is only one. */
function line_of_function(program: string, name: string): number | undefined {
    const definition = new RegExp(`(?<![\\w.:])(?:function\\s+${name}\\s*\\(|${name}\\s*=\\s*function\\b)`, 'g');
    const found = [...program.matchAll(/#script\s*\(\s*lua\s*\)[\s\S]*?#end\b/g)].flatMap(script =>
        [...script[0].matchAll(definition)].map(match => count(program.slice(0, script.index + match.index), '\n') + 1));
    return found.length === 1 ? found[0] : undefined;
}

/** What is wrong with the value given by a function of Lua. */
function hint_of_value(message: string): string | undefined {
    switch (/cannot convert to value \(got (\w+)\)/.exec(message)?.[1]) {
        case undefined: return undefined;
        case 'nil': return 'the function gives no value, at least for these arguments: is a `return` missing?';
        case 'boolean': return 'for true and false, return `1` and `0`, or `clingo.Function("true")`.';
        case 'nan': return 'the result is not a number, as for `0/0`: check the arguments before calculating.';
        default: return 'a function gives a number, a string, a term, or a list of them.';
    }
}

/** The message for the user, and the places of the errors (those that are in some source). */
export function explain(message: string, program: string, sources: Source[] = [], what?: string): {message: string, places: ErrorPlace[]} {
    const lines = lines_of(program);
    const places: ErrorPlace[] = [];
    let positions = 0;
    const only_info = !lines_of(message).some(text => !/^(info|note)/.test(POSITION.exec(text)?.[5] ?? 'info'));

    function locate(line: number, column: number, end_column: number, important: boolean) {
        positions++;
        const find = () => (what ? find_place_around_queries(program, line, column, end_column, sources) : undefined) ??
            find_place(program, line, column, end_column, sources);
        let place = find();
        if (!place && (lines[line - 1] ?? '').trim() === '') {
            // e.g., the program ends too early: at the end of what is written
            while (line > 1 && (lines[line - 1] ?? '').trim() === '') {
                line--;
            }
            column = [...lines[line - 1].trimEnd()].length + 1;
            end_column = column + 1;
            place = find();
        }
        if (place && important) {
            places.push(place);
        }
        const text = place ? lines_of(place.text)[place.line - 1] : lines[line - 1] ?? '';
        const {column: from, end_column: to} = place ?? {column, end_column};
        return `${describe(place, line, column, sources, what)}:${text.trim() === '' ? '' : `\n${quote(text, from, to)}`}`;
    }

    const res = lines_of(message).map((text): string | {text: string, advice?: string} => {
        const [, line, column, end_line, end_column, problem] = POSITION.exec(text)?.map((value, i) => i > 0 && i < 5 ? Number(value ?? 0) : value) as
            [string, number, number, number, number, string] ?? [];
        if (problem === undefined) {
            const lua = LUA_POSITION.exec(text);
            const lua_line = lua && !text.startsWith('*** Info') ? line_of_script(program, +lua[1], text) : undefined;
            const clean = text.replace(/^\*\*\* (?:ERROR|Info ?): \(clingo\): /, '').replace(/\b__A_\d+\b/g, '_');
            if (lua_line === undefined) {
                // the value of a function has no line: where the function is, if the user wrote it (not in our libraries)
                const name = lua || text.startsWith('*** Info') ? undefined : /error calling (\w+): /.exec(text)?.[1];
                const line = name && line_of_function(program, name);
                if (!line || !find_place(program, line, 1, 2, sources)) {
                    return clean;
                }
                const code = lines[line - 1];
                return {
                    text: `${locate(line, [...code].length - [...code.trimStart()].length + 1, [...code].length + 1, true)}\n${clean}`,
                    advice: hint_of_value(text),
                };
            }
            const code = lines[lua_line - 1];
            return `${locate(lua_line, [...code].length - [...code.trimStart()].length + 1, [...code].length + 1, true)}\n${clean.replace(LUA_POSITION, '')}`;
        }
        const content = lines[line - 1] ?? '';
        // more than one line: the first one
        const end = end_line > line ? [...content].length + 1 : Math.max(end_column, column + 1);
        const found = content.slice(offset(content, column), offset(content, end));
        const where = locate(line, column, end, only_info || !/^(info|note)/.test(problem));
        const advice = hint(problem, lines, line, column, (above) => {
            const place = find_place(program, above, 1, 2, sources);
            if (place) {
                // it is where to look
                const above_text = lines_of(place.text)[place.line - 1].trimEnd();
                places.splice(-1, 1, {...place, column: [...above_text].length + 1, end_column: [...above_text].length + 2});
            }
            return place ? `${place.name === '' ? '' : `${place.name}, `}line ${place.line}` : `\`${lines[above - 1].trim().slice(0, LINE_LENGTH)}\``;
        });
        let clear = found.trim() === '' ? problem : problem.replace(/(but got )(<(?:identifier|variable|number|string)>)$/, () => `but got \`${found}\``);
        clear = clear.replace(/expected one of ('[^']*'|<[^>]*>|#\w+) but/, 'expected $1 but');
        WORDS.forEach(([word, meaning]) => { clear = clear.replace(word, meaning); });
        return {text: `${where}\n${clear}`, advice};
    });
    // "parsing failed" and the like say nothing more
    const useful = positions === 0 ? res : res.filter(text => typeof text !== 'string' ||
        !/^(?:parsing failed|expansion of the templates failed|rewriting failed|grounding failed|evaluation of const statements failed|grounding stopped because of errors)$/.test(text));
    // a hint goes after all that clingo says of its error, which can be more lines (e.g., the unsafe variables)
    const written: string[] = [];
    let advice: string | undefined;
    const write_advice = () => {
        if (advice) {
            written.push(`Hint: ${advice}`);
        }
        advice = undefined;
    };
    for (const line of useful) {
        if (typeof line === 'string') {
            written.push(line);
        } else {
            write_advice();
            written.push(line.text);
            advice = line.advice;
        }
    }
    while (advice && written.at(-1)?.trim() === '') {
        written.pop();
    }
    write_advice();
    return {message: written.join('\n').trim(), places};
}

/** An error of an ingredient: if it is of clingo, its message tells where it is (only once: errors go up in the recipe). */
export function explained<T>(error: T, sources: () => Source[]): T {
    if (error instanceof ClingoFailure && !error.explained) {
        const {message, places} = explain(error.message, error.program, sources(), error.what);
        error.message = message;
        error.places = places;
        error.explained = true;
    }
    return error;
}
