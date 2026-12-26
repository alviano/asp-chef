import {readFileSync} from 'node:fs';
import {expect, test} from 'vitest';
import {forget_dragged, REMEMBERS} from '../../scripts/forget-dragged.js';

// if it fails after an update of svelte-dnd-action: if removed elements are not kept anymore, scripts/forget-dragged.js can go
test('the build changes the table of svelte-dnd-action, that is used only by element', () => {
    const code = readFileSync('node_modules/svelte-dnd-action/dist/index.mjs', 'utf8');
    expect(code.split(REMEMBERS)).toHaveLength(2);
    const uses = [...code.matchAll(/elToIdx(?! = new Map)(\.\w+)?/g)].map(([, use]) => use);
    expect(new Set(uses)).toEqual(new Set(['.get', '.set']));
    const {transform} = forget_dragged() as unknown as {transform: (code: string, id: string) => {code: string} | undefined};
    expect(transform(code, 'svelte-dnd-action/dist/index.mjs')?.code).toContain('elToIdx = new WeakMap()');
    expect(transform(code, 'other.js')).toBeUndefined();
});
