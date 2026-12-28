// The theories that clingo can solve here: the difference constraints of clingo-dl, &diff{ x - y } <= 3. Its engine is another
// file (clingo6/theory.cc), loaded only by programs that need it.

/** The program with nothing in its strings, comments and scripts (*? in strings: see to_clingo_6). */
const only_code = (program: string) => program.replace(/#script\b[\s\S]*?#end\b|%\*[\s\S]*?\*%|%.*|"(?:\\.|[^"\\])*?"/g,
    text => text.startsWith('"') ? '""' : ' ');

/**
 * Does the program need clingo-dl? It has &diff, or it says so with `__theory__(dl)`, as the templates of dumbo-asp do
 * (`templates`: the text of those that it names). A `&diff` that the program defines on its own is not that of clingo-dl.
 */
export function needs_clingo_dl(program: string, templates = ''): boolean {
    if (!/&\s*diff|__theory__/.test(program) && !templates.includes('__theory__')) {
        return false;       // most programs: large ones are not read twice
    }
    const code = only_code(`${program}\n${templates}`);
    return /(?<![\w'])__theory__\s*\(\s*dl\b/.test(code) ||
        (/&\s*diff\s*\{/.test(code) && !/&\s*diff\s*\/\s*0\s*:/.test(code));
}
