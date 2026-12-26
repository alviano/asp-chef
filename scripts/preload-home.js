import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A plugin of Vite: the HTML of the app, that is the same for all pages, asks at once also for the files of the main page (its
 * scripts, its styles and the small fonts). The browser would know of them only after the first scripts run, one trip to
 * the server later. The other pages use most of them too.
 */
export function preload_home({ page = 'src/routes/+page.svelte', html = 'build/index.html', base = '' } = {}) {
    let root = '.';
    let files;

    return {
        name: 'preload-home',
        apply: 'build',
        configResolved(config) { root = config.root; },
        generateBundle(_options, bundle) {
            const start = Object.values(bundle).find(file => file.type === 'chunk' && Object.keys(file.modules).some(id => id.startsWith(join(root, page))));
            if (this.environment?.name !== 'client' || !start) {
                return;
            }
            const scripts = new Set(), others = new Set();
            const visit = name => {
                const chunk = bundle[name];
                if (chunk?.type !== 'chunk' || scripts.has(name)) return;
                scripts.add(name);
                chunk.viteMetadata?.importedCss.forEach(css => others.add(css));
                chunk.imports.forEach(visit);
            };
            // the chunk of the route, that imports the one of the page
            const route = Object.values(bundle).find(file => file.type === 'chunk' && file.isEntry && file !== start && file.imports.includes(start.fileName));
            visit((route ?? start).fileName);
            const fonts = Object.keys(bundle).filter(name => /\/(icons|logo|roboto-latin-(400|500|600)-normal)\.[^/]*\.woff2$/.test(name));
            files = { scripts: [...scripts], styles: [...others], fonts };
        },
        buildApp: {
            order: 'post',
            handler() {
                const path = join(root, html);
                if (!files || !existsSync(path)) {
                    throw new Error('preload-home: the files of the main page, or the HTML of the app, were not found');
                }
                const text = readFileSync(path, 'utf8');
                // crossorigin, as Vite and the CSS ask for them: otherwise they are downloaded twice
                const links = [
                    ...files.scripts.map(name => [name, 'rel="modulepreload"']),
                    ...files.styles.map(name => [name, 'rel="preload" as="style" crossorigin']),
                    ...files.fonts.map(name => [name, 'rel="preload" as="font" type="font/woff2" crossorigin']),
                ].filter(([name]) => !text.includes(`${base}/${name}"`)).map(([name, how]) => `<link href="${base}/${name}" ${how}>`);
                writeFileSync(path, text.replace(/(\s*)<title>/, (title, space) => `${links.map(link => space + link).join('')}${title}`));
                console.log(`preload-home: ${links.length} files of the main page added to ${html}`);
            }
        }
    };
}
