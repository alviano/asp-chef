import {expect, it} from "vitest";
import {parse_atoms} from "$lib/core/atoms";
import {graph_problem, model2graph} from "./Graph.logic";

const problem = (model: string[], predicate = '__graph__') => graph_problem(parse_atoms(model), predicate);

it('says why nothing is shown', () => {
    expect(problem(['a', '__graph__(node(1),label("x"))'])).toBeUndefined();
    expect(problem(['__graph__(link(1,2))'])).toBeUndefined();
    expect(problem(['a'])).toContain('no atoms __graph__:');
    for (const atom of ['reach(a,b)', 'reach(1,2)', 'reach', 'reach("a")', 'reach(node(1,2))']) {
        expect(problem([atom], 'reach')).toContain('no atoms reach(node(X)) or reach(link(X,Y))');
    }
});

it('has a node for each end of the links, described or not', () => {
    const graph = (...atoms: string[]) => model2graph({notify: () => {}}, parse_atoms(atoms), {predicate: '__graph__'});
    const {nodes, links} = graph('__graph__(link(a,"b c"),directed)', '__graph__(link(a,2))', '__graph__(node(a),color(red))', 'other(link(x,y))');
    expect(nodes).toEqual([{id: 'a', label: '', color: 'red'}, {id: '"b c"', label: 'b c'}, {id: '2', label: '2'}]);
    expect(links.map(({source, target}) => [source, target])).toEqual([['a', '"b c"'], ['a', '2']]);
    expect(graph('__graph__(defaults,directed)').nodes).toEqual([]);
});
