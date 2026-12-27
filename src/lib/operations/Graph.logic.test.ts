import {expect, it} from "vitest";
import {parse_atoms} from "$lib/core/atoms";
import {graph_problem} from "./Graph.logic";

const problem = (model: string[], predicate = '__graph__') => graph_problem(parse_atoms(model), predicate);

it('says why nothing is shown', () => {
    expect(problem(['a', '__graph__(node(1),label("x"))'])).toBeUndefined();
    expect(problem(['__graph__(link(1,2))'])).toBeUndefined();
    expect(problem(['a'])).toContain('no atoms __graph__:');
    for (const atom of ['reach(a,b)', 'reach(1,2)', 'reach', 'reach("a")', 'reach(node(1,2))']) {
        expect(problem([atom], 'reach')).toContain('no atoms reach(node(X)) or reach(link(X,Y))');
    }
});
