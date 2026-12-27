import {describe, expect, it} from "vitest";
import {AIAssistantUtils} from "./ai_assistant";
import {HOW_TO_TRY, HOW_TO_USE_TEMPLATES, outcome_text, refusal, rules_text, template_text, templates_text} from "./trial";

const requests = (answer: string) => AIAssistantUtils.parseAssistantToolCalls(answer);

describe("requests to try", () => {
    it("are read as the model is told to write them", () => {
        expect(requests(HOW_TO_TRY.match(/```run[^]*?```/)[0])).toEqual([{type: 'run', program: 'link(a,b). link(b,c).\nreach(X,Y) :- link(X,Y).'}]);
        const [search, read] = HOW_TO_USE_TEMPLATES.match(/^\{.*?\}\}/gm);
        expect(requests(search)).toEqual([{type: 'templates', search: 'connected cells'}]);
        expect(requests(read)).toEqual([{type: 'template', names: ['@dumbo/transitive closure']}]);
    });

    it("can have braces, and words around them", () => {
        expect(requests('I try it:\n```run\n{a; b} = 1.\n:- #count{X : p(X)} > 1.\n```\nThen I answer.' + ' More words.'.repeat(60))).toEqual(
            [{type: 'run', program: '{a; b} = 1.\n:- #count{X : p(X)} > 1.'}]);
        expect(requests('```asp\na.\n```')).toEqual([]);
    });

    it("cannot read files nor run scripts", () => {
        expect(refusal('a. #include "/etc/passwd".')).toContain('#include');
        expect(refusal('#script (python)\n#end.')).toContain('#script');
        expect(refusal('a. #show a/0.')).toBeUndefined();
    });
});

describe("templates", () => {
    const template = (name: string, documentation: string) => ({name, documentation, predicates: ['p/1'], program: 'p(1).'});
    const templates = [template('@dumbo/reachable nodes', 'Nodes reached.'), template('@dumbo/transitive closure', 'Compute it.'),
        template('@dumbo/a path', 'A path.'), template('@dumbo/all simple paths', 'All.'), template('@dumbo/grid', 'Cells reached by steps.')];

    it("are found by similar words, those of the name first", () => {
        const lines = templates_text('reachability', templates).split('\n');
        expect(lines.slice(1, 3)).toEqual([expect.stringContaining('reachable nodes (p/1)'), expect.stringContaining('@dumbo/grid')]);
        expect(templates_text('path', templates)).toMatch(/- @dumbo\/a path[^]*- @dumbo\/all simple paths/);
    });

    it("are all named, if few are found", () => {
        expect(templates_text('nothing', templates)).toMatch(/^All the templates: .*reachable nodes.*grid$/);
    });

    it("are given with the line that applies them", () => {
        expect(templates_text('grid', templates)).toContain('`__apply_template__("@dumbo/grid").` with these names, or `__apply_template__("@dumbo/grid", (p, my_p)).` to change p');
        expect(rules_text('a :- b; c.')).toContain('not a disjunction');
        expect(rules_text('a :- b, c. {a; b}.')).not.toContain('disjunction');
    });

    it("are read also without the exact name", () => {
        expect(template_text('Transitive closure', templates)).toContain('```asp\np(1).');
        expect(template_text('reachability', templates)).toContain('There is no template "reachability"');
    });
});

it("the result of clingo in words", () => {
    const result = (models: string[][], more = 'no') => ({Result: 'SATISFIABLE', Call: [{Witnesses: models.map(Value => ({Value}))}], Models: {Number: models.length, More: more}});
    expect(outcome_text(result([['a', 'b']]))).toBe('It has 1 answer set:\na b');
    expect(outcome_text(result([[], ['a']], 'yes'))).toBe('It has at least 2 answer sets:\n(empty)\na');
    expect(outcome_text({Result: 'UNSATISFIABLE', Call: [{}]}, ['careful'])).toBe('It has no answer set.\nWarnings: careful');
});
