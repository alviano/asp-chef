// The theories that clingo can solve here: the difference constraints of clingo-dl, &diff{ x - y } <= 3, and the constraints on
// integers of clingcon, &sum{ 2*x; y } <= 3, and those on rational numbers of clingo-lpx. Their engines are other files (clingo6/theory.cc), loaded only by programs that need them.

export const THEORIES = {
    dl: { solver: 'clingo-dl', what: 'difference constraints' },
    clingcon: { solver: 'clingcon', what: 'constraints on integers' },
    lpx: { solver: 'clingo-lpx', what: 'linear constraints' },
} as const;
/** As in `__theory__(NAME)`. */
export type Theory = keyof typeof THEORIES;

/** What the solvers define, without arguments: clingcon and clingo-lpx have also &diff. */
const ATOMS = ['diff', 'sum', 'nsum', 'dom', 'distinct', 'disjoint', 'minimize', 'maximize', 'show', 'heuristic', 'int'];
const USED = new RegExp(`&\\s*(${ATOMS.join('|')})\\s*(?:\\(\\s*\\)\\s*)?\\{`, 'g');
const DEFINED = new RegExp(`&\\s*(${ATOMS.join('|')})\\s*/\\s*0\\s*:`, 'g');
const MAY_USE = new RegExp(`&\\s*(${ATOMS.join('|')})|__theory__`);

/** The program with nothing in its strings, comments and scripts (*? in strings: see to_clingo_6). */
export const only_code = (program: string) => program.replace(/#script\b[\s\S]*?#end\b|%\*[\s\S]*?\*%|%.*|"(?:\\.|[^"\\])*?"/g,
    text => text.startsWith('"') ? '""' : ' ');

/**
 * The theory that the program needs. It says so with `__theory__(NAME)`, as the templates of dumbo-asp do (`templates`: the
 * text of those that it names), or it has atoms as `&sum`. With only `&diff`, and `&show` and
 * `&minimize` for its variables, it is clingo-dl, that is faster and gives one assignment of the values: clingcon tries them all.
 * `&int` is only of clingo-lpx: for it, clingcon has all the variables integer. Those that the
 * program defines on its own, with `#theory`, are not of a solver.
 */
export function theory_of(program: string, templates = ''): Theory | undefined {
    if (!MAY_USE.test(program) && !templates.includes('__theory__')) {
        return undefined;       // most programs: large ones are not read twice
    }
    const code = only_code(`${program}\n${templates}`);
    const named = new Set(Array.from(code.matchAll(/(?<![\w'])__theory__\s*\(\s*(\w+)/g), ([, name]) => name));
    if (named.size > 0) {       // with more than one, or with another one, the engine gives an error
        return (Object.keys(THEORIES) as Theory[]).find(name => named.has(name));
    }
    const defined = new Set(Array.from(code.matchAll(DEFINED), ([, name]) => name));
    const used = new Set(Array.from(code.matchAll(USED), ([, name]) => name).filter(name => !defined.has(name)));
    if (used.size === 0) {
        return undefined;
    }
    if (used.has('int')) {
        return 'lpx';
    }
    return used.has('diff') && [...used].every(name => ['diff', 'show', 'minimize'].includes(name)) ? 'dl' : 'clingcon';
}

/** The cost of a model given by a theory, for an objective that clingo does not know: "0@2 3@1", "0 3" or "1.5". */
// (only numbers: the program can have such an atom, too, and the cost is in the options of the next run)
const COST = /^__csp_cost\("([-+.@\de]+(?: [-+.@\de]+)*)"\)$/;

/** The same for clingo-lpx: exact, as a number, and whether there is a best value. */
const EXACT_COST = /^__lpx_cost\("([-+*/\de]+)",([-.\d]+),([01])\)$/;

/** Removes the cost of clingo-lpx from the atoms of a model. */
export function take_exact_cost(atoms: string[]): { exact: string, cost: number | string, is_bounded: boolean } | undefined {
    const index = atoms.findIndex(atom => EXACT_COST.test(atom));
    if (index === -1) {
        return undefined;
    }
    const [, exact, cost, bounded] = EXACT_COST.exec(atoms.splice(index, 1)[0])!;
    return { exact, cost: as_cost(cost), is_bounded: bounded === '1' };
}

/** As in the output of clingo: decimals and large integers are strings, that are exact. */
const as_cost = (cost: string) => !cost.includes('.') && Number.isSafeInteger(Number(cost)) ? Number(cost) : cost;

/** Removes the cost from the atoms of a model, and those made for weak constraints (theory.cc). */
export function take_cost(atoms: string[]): (number | string)[] | undefined {
    for (let i = atoms.length - 1; i >= 0; i--) {
        if (atoms[i].startsWith('__csp_weak(')) atoms.splice(i, 1);
    }
    const index = atoms.findIndex(atom => COST.test(atom));
    if (index === -1) {
        return undefined;
    }
    const [atom] = atoms.splice(index, 1);
    return COST.exec(atom)![1].split(' ').map(level => level.replace(/@.*/, '')).map(as_cost);
}
