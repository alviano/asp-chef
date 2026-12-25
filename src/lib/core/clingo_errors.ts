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

/** An error of clingo, with its program; `places` are known after `explain`. */
export class ClingoFailure extends Error {
    readonly program: string;
    places: ErrorPlace[] = [];
    explained = false;

    constructor(message: string, program: string) {
        super(message);
        this.program = program;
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
function describe(place: ErrorPlace | undefined, line: number, sources: Source[]): string {
    if (place) {
        return `${place.name === '' ? 'Line' : `${place.name.replace(/^t/, 'T')}, line`} ${place.line}, column ${place.column}`;
    }
    return sources.length === 0 ? `Line ${line}` : 'In the program, with the atoms from above';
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
    if (/syntax error/.test(problem) || /expected one of (?:.* )?'\.'(?: |$)/.test(problem)) {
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

/** The message for the user, and the places of the errors (those that are in some source). */
export function explain(message: string, program: string, sources: Source[] = []): {message: string, places: ErrorPlace[]} {
    const lines = lines_of(program);
    const places: ErrorPlace[] = [];
    let positions = 0;
    const only_info = !lines_of(message).some(text => !/^(info|note)/.test(POSITION.exec(text)?.[5] ?? 'info'));

    function locate(line: number, column: number, end_column: number, important: boolean) {
        positions++;
        let place = find_place(program, line, column, end_column, sources);
        if (!place && (lines[line - 1] ?? '').trim() === '') {
            // e.g., the program ends too early: at the end of what is written
            while (line > 1 && (lines[line - 1] ?? '').trim() === '') {
                line--;
            }
            column = [...lines[line - 1].trimEnd()].length + 1;
            end_column = column + 1;
            place = find_place(program, line, column, end_column, sources);
        }
        if (place && important) {
            places.push(place);
        }
        const text = place ? lines_of(place.text)[place.line - 1] : lines[line - 1] ?? '';
        const {column: from, end_column: to} = place ?? {column, end_column};
        return `${describe(place, line, sources)}:${text.trim() === '' ? '' : `\n${quote(text, from, to)}`}`;
    }

    const res = lines_of(message).map((text) => {
        const [, line, column, end_line, end_column, problem] = POSITION.exec(text)?.map((value, i) => i > 0 && i < 5 ? Number(value ?? 0) : value) as
            [string, number, number, number, number, string] ?? [];
        if (problem === undefined) {
            const lua = LUA_POSITION.exec(text);
            const lua_line = lua && !text.startsWith('*** Info') ? line_of_script(program, +lua[1], text) : undefined;
            const clean = text.replace(/^\*\*\* (?:ERROR|Info ?): \(clingo\): /, '').replace(/\b__A_\d+\b/g, '_');
            if (lua_line === undefined) {
                return clean;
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
        return `${where}\n${clear}${advice ? `\nHint: ${advice}` : ''}`;
    });
    // "parsing failed" and the like say nothing more
    const useful = positions === 0 ? res : res.filter(text =>
        !/^(?:parsing failed|rewriting failed|grounding failed|evaluation of const statements failed|grounding stopped because of errors)$/.test(text));
    return {message: useful.join('\n').trim(), places};
}

/** An error of an ingredient: if it is of clingo, its message tells where it is (only once: errors go up in the recipe). */
export function explained<T>(error: T, sources: () => Source[]): T {
    if (error instanceof ClingoFailure && !error.explained) {
        const {message, places} = explain(error.message, error.program, sources());
        error.message = message;
        error.places = places;
        error.explained = true;
    }
    return error;
}
