// The templates of dumbo-asp, and programs that a model tries before it suggests them. No imports of the app: it can be tested alone.
import {shorten} from "./local_assistant_prompt";

export const HOW_TO_TRY = `You can try a program, on its own and with facts of your example in it: the answer sets, or the errors, are given to you. Reply only with
\`\`\`run
link(a,b). link(b,c).
reach(X,Y) :- link(X,Y).
\`\`\`
Try the rules that are not trivial, or that the user wants tested, before you suggest them. Never put the facts of the example in the recipe.
Programs can call functions for strings and numbers, that need no ingredient and no script: \`@string_concat("a", X)\`, \`@string_upper(S)\`, \`@string_sub(S, 1, 3)\`, \`@string_format("%.2f", X)\`, \`@expr("math.sqrt(", X, ")")\`. The documentation of Lua @-terms has them all.`;

/** Only if the user or the recipe names them: qwen3.6 looked for templates also for rules of two lines. */
export const HOW_TO_USE_TEMPLATES = `There are also templates of dumbo-asp, that is, rules for common problems (graphs, grids, orders, aggregates...). If the user wants them:
{"system_call":{"type":"templates","search":"connected cells"}} searches them by words of the problem;
{"system_call":{"type":"template","names":["@dumbo/transitive closure"]}} gives the predicates and the rules of some.
A program applies a template with the line that is given with it. By default the predicates have the names of the template; each pair (NAME IN THE TEMPLATE, NAME IN THE PROGRAM) changes one: \`__apply_template__("@dumbo/transitive closure", (relation, link), (closure, reach)).\` reads link/2 and computes reach/2. A \`run\` block can have it, and an \`expand\` block, written as the \`run\` one, gives the expanded rules.

In the recipe, write that line in the \`rules\` of Search Models, Optimize, Union or Intersection, with your other rules: they expand it. No other ingredient is needed. Write the expanded rules instead only if the user wants to see or to change them.

For times and schedules, a program can have the difference constraints of clingo-dl, only on differences of two variables or of a variable and 0: \`&diff{ start(T) - start(S) } <= -D :- before(T,S), duration(T,D).\`, and \`&diff{ 0 - start(T) } <= 0 :- task(T).\` for no negative time. Do not declare them with #theory. The values are atoms \`__value__(start(a),3)\` of the output, that only the ingredients below can read. For the shortest total time, use Optimize with \`&diff{ start(T) - end } <= -D :- duration(T,D). &minimize{ end }.\`: only one variable, and no #minimize or weak constraints together. \`&show{ end; start/1 }.\` limits the values in the output. The templates "@dumbo/dl ..." use them.

For sums of integer variables, a program can have the constraints of clingcon: \`&dom{ 0..M } = made(P) :- product(P,M).\` (always give a domain), \`&sum{ H*made(P) : hours(P,H) } <= T :- time(T).\`, \`&distinct{ place(X) : item(X) }.\`, and \`&disjoint{ start(T)@D : task(T,D) }.\` for tasks that do not overlap. Only integers: for decimals multiply all the constraint, or use rational numbers as below. The values are atoms \`__value__(made(chair),3)\` of the output, and each assignment is another model. \`&minimize{ x; 2*y }.\` and \`&maximize{ x }.\` are for Optimize, also with weak constraints; the cost of \`&maximize\` is negative. The templates "@dumbo/csp ..." use them.

For amounts that are not integers, as in linear programming, add \`__theory__(lpx).\` to the program: then \`&sum\` is of clingo-lpx, with exact decimals: \`&sum{ kilos(F) } >= 0 :- food(F,P).\` (always say what is not negative), \`&sum{ P*kilos(F) : food(F,P) } = 0.2.\`. \`&int{ pieces }.\` for integer variables. Each model has one assignment, the best one with \`&minimize{ C*kilos(F) : price(F,C) }.\` or \`&maximize\`; use Optimize for the best models, without #minimize or weak constraints. The values have three arguments, the exact one and a number: \`__value__(kilos(oats),"2/3",0.6666666667)\`. No &distinct and &disjoint. The templates "@dumbo/lpx ..." use them.`;

export interface Template {
    name: string;
    documentation: string;
    predicates: string[];
    program: string;
}

/** Why a program of a model is not run: nobody has read it, and these read files or run code (also on the server). */
export function refusal(program: string): string | undefined {
    const found = /#\s*(script|include)\b/.exec(program)?.[1];
    return found && `Programs with #${found} are not accepted here.`;
}

const words_of = (text: string) => text.toLowerCase().match(/[a-z]{3,}/g) ?? [];

/** Whether two words have the same root, more or less: reachability and reachable, path and paths. */
function are_similar(first: string, second: string): boolean {
    const length = Math.min(first.length, second.length);
    let same = 0;
    while (same < length && first[same] === second[same]) {
        same++;
    }
    return same >= 5 || (same >= 3 && same === length && Math.abs(first.length - second.length) <= 2);
}

/** The templates with similar words, those in the name first; all the names if they are few. */
export function templates_text(search: string, templates: Template[], max = 10): string {
    const words = [...new Set(words_of(search))].filter(word => !['the', 'and', 'for', 'dumbo', 'asp', 'template', 'templates'].includes(word));
    const has = (text: string, word: string) => words_of(text).some(other => are_similar(word, other));
    const found = templates
        .map(template => ({template, score: words.reduce((sum, word) => sum + (has(template.name, word) ? 3 : 0) + (has(template.documentation, word) ? 1 : 0), 0)}))
        .filter(({score}) => score > 0)
        .sort((a, b) => b.score - a.score || a.template.name.length - b.template.name.length)
        .slice(0, max);
    return [
        ...(found.length > 0 ? [`Templates for "${search}":\n${found.map(({template}) =>
            `- ${template.name} (${template.predicates.join(', ')}): ${shorten(template.documentation.replace(/\s+/g, ' ').trim(), 200)} Apply it with ${application(template)}`).join('\n')}`] : []),
        ...(found.length < 3 ? [`All the templates: ${templates.map(({name}) => name).join(', ')}`] : []),
    ].join('\n\n');
}

/** How to apply it, ready to copy. */
function application({name, predicates}: Template): string {
    const names = [...new Set(predicates.map(predicate => predicate.split('/')[0]))];
    return `\`__apply_template__("${name}").\`${names.length > 0 ? ` with these names, or \`__apply_template__("${name}", (${names[0]}, my_${names[0].replace(/^_+/, '')})).\` to change ${names[0]}` : ''}`;
}

/** Expanded rules, or those of a template. */
export function rules_text(program: string): string {
    return `\`\`\`asp\n${program}\n\`\`\`${/:-[^.]*;/.test(program) ? '\n(In the body of a rule ";" is the same as ",": it is not a disjunction.)' : ''}`;
}

export function template_text(name: string, templates: Template[]): string {
    const plain = (text: string) => text.toLowerCase().replace(/^@dumbo\//, '').trim();
    const template = templates.find(template => plain(template.name) === plain(name));
    return template ? `Template "${template.name}", with predicates ${template.predicates.join(', ')}:\n${template.documentation.trim()}\nApply it with ${application(template)}\n${rules_text(template.program)}`
        : `There is no template "${name}". ${templates_text(name, templates, 5)}`;
}

/** What clingo gives, for the model. */
export function outcome_text(result: any, warnings: string[] = []): string {
    const models: string[][] = (result.Call ?? []).at(-1)?.Witnesses?.map(({Value}) => Value ?? []) ?? [];
    return [
        result.Result === 'UNSATISFIABLE' || models.length === 0 ? 'It has no answer set.'
            : `It has ${result.Models?.More === 'yes' ? `at least ${models.length}` : models.length} answer set${models.length === 1 ? '' : 's'}${models.length > 3 ? ', the last 3' : ''}:`,
        ...models.slice(-3).map(atoms => shorten(atoms.join(' '), 2000) || '(empty)'),
        ...(warnings.length > 0 ? [`Warnings: ${shorten(warnings.join('\n'), 1000)}`] : []),
    ].join('\n');
}
