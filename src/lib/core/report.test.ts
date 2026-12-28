import {describe, expect, it} from 'vitest';
import {LONGEST_ADDRESS, REPOSITORY, report_address, title_of} from './report';

const report = {kind: 'problem', text: 'The graph is empty\nafter a reload & more', version: '2.0.0', browser: 'Firefox'} as const;
const parts = (url: string) => {
    const {origin, pathname, searchParams} = new URL(url);
    return {page: origin + pathname, title: searchParams.get('title'), body: searchParams.get('body')};
};

describe('a report', () => {
    it('is a new issue on GitHub', () => {
        const {url, to_paste} = report_address(report);
        expect(to_paste).toBeUndefined();
        expect(parts(url)).toEqual({page: `${REPOSITORY}/issues/new`, title: 'The graph is empty',
            body: 'The graph is empty\nafter a reload & more\n\n---\nProblem from ASP Chef 2.0.0, Firefox'});
    });

    it('says nothing on the browser for a suggestion', () => {
        expect(parts(report_address({...report, kind: 'suggestion'}).url).body).toMatch(/Suggestion from ASP Chef 2.0.0$/);
    });

    it('has the recipe and its errors, that cannot close their block', () => {
        const {body} = parts(report_address({...report, recipe: 'https://chef.test/#abc!', errors: ['#1. a ``` b']}).url);
        expect(body).toContain('````\n#1. a ``` b\n````');
        expect(body).toContain('**Recipe**\n\nhttps://chef.test/#abc!');
    });

    it('gives what is too long to be pasted', () => {
        const recipe = `https://chef.test/#${'a'.repeat(9000)}`;
        const long_recipe = report_address({...report, recipe});
        expect(long_recipe.to_paste).toBe(recipe);
        expect(long_recipe.url.length).toBeLessThanOrEqual(LONGEST_ADDRESS);
        expect(parts(long_recipe.url).body).toContain('after a reload & more');

        const long_text = report_address({...report, text: `Help\n${'è '.repeat(5000)}`, recipe});
        expect(long_text.url.length).toBeLessThanOrEqual(LONGEST_ADDRESS);
        expect(long_text.to_paste).toContain('è è');
        expect(long_text.to_paste).toContain(recipe);
    });

    it('has a short title', () => {
        expect(title_of('  One line  ')).toBe('One line');
        const title = title_of('word '.repeat(40));
        expect(title.length).toBeLessThanOrEqual(80);
        expect(title).toMatch(/word…$/);
    });
});
