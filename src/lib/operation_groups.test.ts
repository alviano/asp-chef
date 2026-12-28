import { beforeEach, expect, it } from 'vitest';
import { settings } from '$lib/state.svelte';
import { GROUPS, found_sections, group_of, group_operations, groups_named, open_groups, toggle_group } from './operation_groups';

// the names of the operations of the app
const names = [...Object.values(import.meta.glob<string>('/src/lib/operations/**/*.logic.ts', { eager: true, import: 'operation' })),
    'Documentation'];     // it has only a component
const components = Object.keys(import.meta.glob(['/src/lib/operations/**/*.svelte', '!/src/lib/operations/**/+*.svelte']));

beforeEach(() => { settings.open_groups = undefined; });

it('has a group for each operation of the app, and no operation that does not exist', () => {
    expect(names.length).toBe(components.length);
    expect(names.filter(name => group_of(name) === 'others')).toEqual([]);
    const listed = GROUPS.flatMap(({ operations }) => operations ?? []);
    expect(listed.filter(name => !names.includes(name))).toEqual([]);
    expect(new Set(listed).size).toBe(listed.length);
});

it('shows each operation once, those of the user first and the deprecated ones last', () => {
    const sections = group_operations([...names, '&r/mine', '&js-me/Mine', '&py-me/Mine', 'Unknown'], ['solve']);
    expect(sections.flatMap(({ operations }) => operations).sort()).toEqual([...names, '&r/mine', '&js-me/Mine', '&py-me/Mine', 'Unknown'].sort());
    expect(sections[0]).toMatchObject({ title: 'Yours', operations: ['&r/mine', '&js-me/Mine', '&py-me/Mine'], open: false });
    expect(sections[1]).toMatchObject({ title: 'Solve', open: true });
    expect(sections.at(-1).title).toBe('@deprecated');
    expect(group_operations(names, []).map(({ id }) => id)).not.toContain('yours');
});

it('finds a group by its name, without what is already found', () => {
    const found = (text: string, already: string[] = []) => groups_named(names, text, already).map(({ id }) => id);
    expect(found('Charts')).toEqual(['charts']);
    expect(found('load from')).toEqual(['web']);
    expect(found('atoms')).toEqual(['atoms']);
    expect(found('char')).toEqual([]);
    expect(found('')).toEqual([]);
    expect(groups_named(names, 'graphs', ['Graph'])[0].operations).not.toContain('Graph');
});

it('shows the groups named after what has the text in its name, but before what is deprecated', () => {
    const found = ['Chart.js', '@deprecated/Apex Charts'];
    expect(found_sections(found, groups_named(names, 'charts', found)).map(({ id }) => id)).toEqual(['found', 'charts', 'last']);
    expect(found_sections(found, [])).toEqual([{ id: 'found', title: '', operations: found, open: true }]);
});

it('remembers the open groups, whatever was saved', () => {
    expect(open_groups()).toEqual(['solve']);
    toggle_group('atoms');
    toggle_group('solve');
    expect(settings.open_groups).toEqual(['atoms']);
    toggle_group('atoms');
    expect(open_groups()).toEqual([]);
    settings.open_groups = {} as string[];
    expect(open_groups()).toEqual(['solve']);
});
