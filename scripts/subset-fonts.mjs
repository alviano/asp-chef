// The icons and the letters of the logo that the app uses, in small fonts: src/lib/fonts/. The whole fonts (131 KB and 57 KB)
// are downloaded only by pages that use other characters of them, as recipes can do: see unicode-range in fonts.css.
//
// To run when src/lib/fonts/fonts.test.ts asks for it, that is when the app uses a new icon:
//   npm install --no-save subset-font && node scripts/subset-fonts.mjs
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const target = join(root, 'src/lib/fonts');
const LOGO = 'ASP Chef';
const NO_ICONS = ['related_operations.ts'];     // common words, that are also names of icons

/** The code points of the icons whose name is in a string or in a class of the sources (also a few that are other words). */
export function icons_in_use() {
    const icons = JSON.parse(readFileSync(join(root, 'node_modules/bootstrap-icons/font/bootstrap-icons.json'), 'utf8'));
    const used = new Map();
    for (const file of readdirSync(join(root, 'src'), { recursive: true, withFileTypes: true })) {
        if (file.isFile() && /\.(svelte|ts|js|css|html)$/.test(file.name) && !/\.test\.ts$/.test(file.name) && !NO_ICONS.includes(file.name)) {
            for (const [, name] of readFileSync(join(file.parentPath, file.name), 'utf8').matchAll(/(?:["'`]|\bbi-)([a-z0-9]+(?:-[a-z0-9]+)*)(?=["'`\s])/g)) {
                if (Object.hasOwn(icons, name)) {
                    used.set(name, icons[name]);
                }
            }
        }
    }
    return new Map([...used].sort(([, a], [, b]) => a - b));
}

const range = codes => codes.map(code => `U+${code.toString(16)}`).join(', ');

async function main() {
    const name = 'subset-font';      // not installed with the app: Vite must not look for it in the tests
    const { default: subset_font } = await import(/* @vite-ignore */ name);
    const icons = icons_in_use();
    const icon_codes = [...icons.values()];
    const logo_codes = [...new Set(LOGO)].map(letter => letter.codePointAt(0)).sort((a, b) => a - b);
    const make = async (source, name, codes) => {
        const font = await subset_font(readFileSync(join(root, 'node_modules', source)), String.fromCodePoint(...codes), { targetFormat: 'woff2' });
        writeFileSync(join(target, name), font);
        console.log(`${name}: ${codes.length} characters, ${font.length} bytes`);
    };
    await make('bootstrap-icons/font/fonts/bootstrap-icons.woff2', 'icons.woff2', icon_codes);
    await make('@fontsource/rock-salt/files/rock-salt-latin-400-normal.woff2', 'logo.woff2', logo_codes);
    writeFileSync(join(target, 'fonts.css'), `/* Written by scripts/subset-fonts.mjs. After the whole fonts, that are for the characters that are not here. */
@font-face {
    font-family: bootstrap-icons;
    font-display: block;
    src: url('./icons.woff2') format('woff2');
    unicode-range: ${range(icon_codes)};
}

@font-face {
    font-family: 'Rock Salt';
    font-display: swap;
    src: url('./logo.woff2') format('woff2');
    unicode-range: ${range(logo_codes)};
}
`);
}

if (import.meta.main) {
    await main();
}
