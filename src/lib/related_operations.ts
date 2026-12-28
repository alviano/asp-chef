// What to propose when no operation has the text to find in its name: it can be another word for it, or mistyped.
import {search} from "$lib/palette";

/** Words for what operations do, that are not in their names. The operations that are more likely to be wanted go first. */
export const OTHER_WORDS: Record<string, string[]> = {
    'plot chart diagram bar pie histogram': ['Chart.js', 'Vega', 'Billboard.js', '@vis.js/Graph2d'],
    'graph network node edge arc': ['Graph', '@vis.js/Network'],
    'tree hierarchy': ['TreeSpider', 'Graph'],
    '3d surface': ['@vis.js/Graph3d'],
    'calendar gantt schedule time': ['@vis.js/Timeline'],
    'draw picture canvas svg': ['Fabric.js', 'Graph', '@preview/Image Capture'],
    'camera photo webcam': ['@preview/Image Capture'],
    'grid spreadsheet excel rows columns': ['Table', 'Tabulator', 'Parse CSV', 'Generate CSV'],
    'tsv': ['Parse CSV', 'Generate CSV'],
    'solve solver clingo run asp program rules answer stable guess check': ['Search Models', 'Optimize'],
    'minimize maximize optimum optimal best cost weak': ['Optimize', 'Set Optimization Strategy'],
    'order rank': ['Sort Canonical', 'Sort by Predicate or Argument', 'Sort Models Canonically'],
    'delete drop hide keep only': ['Filter', 'Select Predicates', 'Show', 'Remove Empty Models'],
    'text html message write': ['Markdown', 'Output'],
    'print display view': ['Output', 'Table', 'Markdown'],
    'template replace variable': ['Expand Mustache Queries', 'Regex Substitution'],
    'form question input button ask': ['SurveyJS', 'Slider', 'Keybinding'],
    'number range': ['Slider'],
    'json': ['JSON Path', 'JSON Path Plus'],
    'download fetch url http file load': ['GitHub', 'npm', 'Server', 'HackMD'],
    'js code function script': ['Javascript', '@preview/Python', 'Lua @-terms'],
    'numpy pandas networkx': ['@preview/Python'],
    'save variable memory copy': ['Store', 'Restore'],
    'first choose pick one': ['Select Model'],
    'duplicate duplicates distinct': ['Unique', 'Unique Consecutive'],
    'closure reach reachability path': ['Transitive Closure', 'Symmetric Closure'],
    'constraint cp': ['MiniZinc'],
    'ai llm gpt chat claude openai': ['@LLMs/Chat Completion', '@LLMs/Config', '@LLMs/Register API Key'],
    'party celebrate': ['Confetti.js'],
    'include import subrecipe nested': ['Recipe'],
    'wait delay repeat interval': ['Timer'],
    'why explain explanation': ['@dumbo/Explanation Graph'],
    'base64': ['Encode', 'Decode Input', 'Output Encoded Content'],
};

/** How many letters are missing, added, changed or swapped with the next one, to go from `a` to `b`. */
export function typos(a: string, b: string): number {
    const rows = [Array.from({length: b.length + 1}, (_, j) => j)];
    for (let i = 1; i <= a.length; i++) {
        rows.push([i]);
        for (let j = 1; j <= b.length; j++) {
            rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
                i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? rows[i - 2][j - 2] + 1 : Infinity);
        }
    }
    return rows[a.length][b.length];
}

/** The typos in a word that is not finished yet: the best among the beginnings of `target`. */
function typos_so_far(word: string, target: string): number {
    const lengths = [-1, 0, 1].map(change => word.length + change).filter(length => length < target.length);
    return Math.min(typos(word, target), ...lengths.map(length => typos(word, target.slice(0, length))));
}

const typos_allowed = (word: string) => word.length < 4 ? 0 : word.length < 8 ? 1 : 2;
const words_of = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(word => word !== '');

/** Operations (some of `names`) for a text that is in none of them. Empty for what looks like a regular expression. */
export function related_operations(names: string[], text: string): string[] {
    const words = words_of(text);
    if (words.length === 0 || !/^[\p{L}\p{N}\s.@/&_-]+$/u.test(text)) {
        return [];
    }
    const without_spaces = (name: string) => name.toLowerCase().replaceAll(' ', '');
    const by_name = new Map(names.map(name => [without_spaces(name), name]));
    const meant = Object.entries(OTHER_WORDS)
        .filter(([others]) => words.some(word => others.split(' ').some(other => other === word || (word.length >= 4 && other.startsWith(word)))))
        .flatMap(([, operations]) => operations.map(name => by_name.get(without_spaces(name))).filter(name => name !== undefined));

    const mistyped = names.map(name => {
        const targets = words_of(name);
        const each = words.map(word => {
            const fewest = Math.min(...targets.map(target => typos_so_far(word, target)));
            return fewest <= typos_allowed(word) ? fewest : Infinity;
        });
        return {name, typos: each.reduce((sum, value) => sum + value, 0)};
    }).filter(({typos}) => typos < Infinity).sort((a, b) => a.typos - b.typos).map(({name}) => name);

    return [...new Set([...meant, ...mistyped])];
}

/** For Ctrl K: the operations with the words of the text, or those related to it if there are none. */
export function find_operations(names: string[], text: string): {operations: string[], related: boolean} {
    const operations = search(names, name => name, text);
    return operations.length > 0 ? {operations, related: false} : {operations: related_operations(names, text), related: true};
}
