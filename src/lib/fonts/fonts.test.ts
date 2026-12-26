import {readFileSync} from 'node:fs';
import {expect, it} from 'vitest';
import {icons_in_use} from '../../../scripts/subset-fonts.mjs';

it('has all the icons in use (if not, run scripts/subset-fonts.mjs: it says how)', () => {
    const css = readFileSync('src/lib/fonts/fonts.css', 'utf8');
    const missing = [...icons_in_use()].filter(([, code]) => !css.includes(`U+${code.toString(16)}`)).map(([name]) => name);
    expect(missing).toEqual([]);
});
