import { describe, expect, it } from 'vitest';
import { costs_as_text, options_of_clingo_6, reified_as_in_clingo_5, to_clingo_6 } from './clingo6';

describe('to_clingo_6', () => {
    it.each([
        ['a :- not p(_).', 'a :- not p(*).'],
        ['a(X) :- q(X,_), not p(f(X,_), _), r(_).', 'a(X) :- q(X,_), not p(f(X,*), *), r(_).'],
        ['a :- not -p(_), not not _q(_).', 'a :- not -p(*), not not _q(*).'],
        [':- not p (_). b :- c(_).', ':- not p (*). b :- c(_).'],
    ])('%s', (before, after) => expect(to_clingo_6(before)).toBe(after));

    it.each([
        'a(_b, X_) :- not p(X_, _b, _B).',
        'a("not p(_)") :- not p("_ )", 1).',
        '% not p(_)\na.', '%* not p(_)\n not q(_) *% a.',
        '#script (lua) -- not p(_)\n#end.', 'a :- not b, c(_).', 'knot(_) :- knot(_).',
    ])('unchanged: %s', (program) => expect(to_clingo_6(program)).toBe(program));
});

describe('reified programs', () => {
    it('have the format of clingo 5', () => {
        // {a}. b. c :- a. #show x : a. #show x : c. #show b/0. #show a/0.
        expect(reified_as_in_clingo_5([
            'tag(incremental).', 'atom_tuple(0).', 'atom_tuple(0,1).', 'literal_tuple(0).', 'rule(choice(0),normal(0)).',
            'atom_tuple(1).', 'atom_tuple(1,2).', 'rule(disjunction(1),normal(0)).',
            'outputTerm(f("),(",x),0).', 'literal_tuple(1).', 'literal_tuple(1,1).', 'output(0,1).',
            'outputAtom(b,2).', 'outputAtom(a,1).', 'outputAtom(c,3).',
        ])).toEqual([
            'atom_tuple(0).', 'atom_tuple(0,1).', 'literal_tuple(0).', 'rule(choice(0),normal(0)).',
            'atom_tuple(1).', 'atom_tuple(1,2).', 'rule(disjunction(1),normal(0)).',
            'literal_tuple(1).', 'literal_tuple(1,1).', 'output(f("),(",x),1).',
            'output(b,0).', 'output(a,1).', 'literal_tuple(2).', 'literal_tuple(2,3).', 'output(c,2).',
        ]);
    });
});

it('the options of clingo 5 have the names of clingo 6', () => {
    expect(options_of_clingo_6(['--output=reify', '--outf=2', '--opt-mode=optN'])).toEqual(['--convert=reify', '--outf=2', '--opt-mode=optN']);
});

describe('costs', () => {
    it('keep their digits', () => {
        expect(JSON.parse(costs_as_text('{"Value": ["a(\\"Costs\\": [1.0])"], "Costs": [5.0, -0.25, 3, 12000000000000000.370368]}')))
            .toEqual({ Value: ['a("Costs": [1.0])'], Costs: ['5.0', '-0.25', 3, '12000000000000000.370368'] });
        expect(costs_as_text('{"Costs": []}')).toBe('{"Costs": []}');
    });
});
