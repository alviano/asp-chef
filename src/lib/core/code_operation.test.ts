import { describe, expect, it } from 'vitest';
import { declared_options, description_of, javascript_problem, models_of, with_defaults } from './code_operation';
import { thrown } from './code_error';
import { strings } from './testing';

describe('the options of the code', () => {
    it('are declared in lines; other things are ignored', () => {
        expect(declared_options(['A|number|a number|1|2', 'B|bool||TRUE', 'C|what', 5])).toEqual([
            { name: 'A', type: 'number', placeholder: 'a number', default: '1|2' },
            { name: 'B', type: 'bool', placeholder: '', default: true },
            { name: 'C', type: 'text', placeholder: '', default: '' },
        ]);
        expect(description_of(['A|text'])).toMatchObject({ name: undefined, options: [{ name: 'A' }] });
        expect(description_of([[{ str: 'a' }]]).options).toEqual([]);     // models: the code ignores DESCRIBE
        expect(description_of(undefined).options).toEqual([]);
    });

    it('have the default values, unless the recipe has its own', () => {
        const declared = declared_options(['A|number||10', 'B|bool||true', 'C|bool||true']);
        const values = { A: '', C: 'false', old: 'x' };
        expect(with_defaults(values, declared)).toEqual({ A: '', B: true, C: false, old: 'x' });
        expect(values).toEqual({ A: '', C: 'false', old: 'x' });
        expect(with_defaults(undefined, declared)).toEqual({ A: '10', B: true, C: true });
    });
});

it('what is not a list of models is explained', () => {
    expect(strings(models_of([[{ str: 'a' }, { str: 'b(1)' }], []]))).toEqual([['a', 'b(1)'], []]);
    expect(() => models_of(undefined)).toThrow('The code returned nothing');
    expect(() => models_of(null)).toThrow('must return a list of models, and not null');
    expect(() => models_of([{ str: 'a' }])).toThrow('model 1 is the atom a (to give one model, return it between [ and ])');
    expect(() => models_of([[], [undefined]])).toThrow('atom 1 of model 2 is undefined');
    expect(() => models_of([['b']])).toThrow('with their text in str: atom 1 of model 1 is "b"');
    expect(() => models_of([[{ str: 5 }]])).toThrow('is {"str":5}');
});

describe('errors of JavaScript code', () => {
    it('are texts, whatever is thrown', () => {
        expect(thrown({ code: 3 }).err).toBe('{"code":3}');
        expect(thrown(null).err).toBe('null');
        expect(thrown('').err).toBe('Error');
        expect(thrown(new TypeError('x'))).toMatchObject({ err: 'TypeError: x', stack: expect.stringContaining('TypeError: x') });
    });

    it('have the place of the first function of the code in the stack', () => {
        const code = 'const x = 1;\n"😀"; foo();';
        const place = { message: 'E', line: 2, column: 6, end_column: 9 };
        const chrome = 'E\n    at Array.map (<anonymous>)\n    at eval (eval at onmessage (http://x/a.js:3:9), <anonymous>:4:7)\n    at onmessage (http://x/a.js:3:9)';
        expect(javascript_problem({ err: 'E', stack: chrome }, code)).toEqual(place);
        expect(javascript_problem({ err: 'E', stack: 'anonymous@http://x/a.js line 3 > AsyncFunction:4:7\nonmessage@http://x/a.js:3:9' }, code)).toEqual(place);
        expect(javascript_problem({ err: 'E', stack: 'onmessage@http://x/a.js:3:9' }, code)).toEqual({ message: 'E' });
        expect(javascript_problem({ err: 'E' }, code)).toEqual({ message: 'E' });
    });
});
