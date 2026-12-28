import { currentCompletions } from '@codemirror/autocomplete';
import { EditorView } from '@codemirror/view';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import CodeMirror from './CodeMirror.svelte';

// as the options of an ingredient: a new object at each change of the recipe
let options = $state.raw({ text: 'a.' });
let component: Record<string, unknown> | undefined;

async function editor() {
    options = { text: 'a.' };
    component = mount(CodeMirror, { target: document.body, props: { get value() { return options.text; }, set value(text) { options = { text }; } } });
    const view = await vi.waitFor(() => {
        const found = EditorView.findFromDOM(document.querySelector('.cm-editor') as HTMLElement);
        expect(found).toBeTruthy();
        return found as EditorView;
    });
    await tick();
    return view;
}

afterEach(() => unmount(component!));

it('keeps what is being typed when the recipe changes elsewhere', async () => {
    const view = await editor();
    view.dispatch({ changes: { from: 2, insert: ' b.' } });
    options = { text: 'a.' };
    flushSync();
    expect(view.state.doc.toString()).toBe('a. b.');
    await vi.waitFor(() => expect(options.text).toBe('a. b.'));
});

it('shows a new value', async () => {
    const view = await editor();
    options = { text: 'c.' };
    flushSync();
    expect(view.state.doc.toString()).toBe('c.');
});

it('suggests what the ingredient knows when it is asked, not when the editor was shown', async () => {
    let models = [[{ str: 'old(1)', predicate: 'old', terms: [{ str: '1', number: 1 }] }]];
    component = mount(CodeMirror, { target: document.body, props: { asp: true, value: '', completion: () => ({ models }) } });
    const view = await vi.waitFor(() => {
        const found = EditorView.findFromDOM(document.querySelector('.cm-editor') as HTMLElement);
        expect(found).toBeTruthy();
        return found as EditorView;
    });
    models = [[{ str: 'edge(1)', predicate: 'edge', terms: [{ str: '1', number: 1 }] }]];
    view.dispatch({ changes: { from: 0, insert: 'ed' }, selection: { anchor: 2 }, userEvent: 'input.type' });
    await vi.waitFor(() => expect(currentCompletions(view.state).map(({ label }) => label)).toEqual(['edge']));
});
