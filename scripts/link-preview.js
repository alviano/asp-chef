import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A plugin of Vite: the picture that chats and social networks show for a link to the app. They want its whole address,
 * which depends on the site (VITE_DOMAIN) and on the version of the app (base). The texts are in src/app.html.
 */
export function link_preview({ html = 'build/index.html', picture = 'preview.jpg', base = '' } = {}) {
    let root = '.', domain;

    return {
        name: 'link-preview',
        apply: 'build',
        configResolved(config) {
            root = config.root;
            domain = config.env.VITE_DOMAIN;
        },
        buildApp: {
            order: 'post',
            handler() {
                const path = join(root, html);
                if (!domain || !existsSync(path)) {     // without a site there is no address to give
                    return;
                }
                const tags = [
                    ['og:image', new URL(`${base}/${picture}`, domain).href],
                    ['og:image:width', '1200'],
                    ['og:image:height', '630'],
                    ['og:image:alt', 'The logo of ASP Chef: a chef with sunglasses beside a red pepper'],
                ].map(([name, content]) => `<meta property="${name}" content="${content}" />`);
                writeFileSync(path, readFileSync(path, 'utf8').replace(/(\s*)<title>/, (title, space) => `${tags.map(tag => space + tag).join('')}${title}`));
            }
        }
    };
}
