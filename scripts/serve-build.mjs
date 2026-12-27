// Serves build/ as Netlify does (netlify.toml): files as they are, index.html for every other path (with
// status 404 for missing files of the app), no frames.
//
//   npm run build && node scripts/serve-build.mjs [port]          (default port: 5199)
//   npm run build:site && node scripts/serve-build.mjs    with version 1, at /v1/
//
// Measure the app here, not on `vite preview`: preview renders each page with SvelteKit's server, whose HTML also
// links the stylesheets of every component loaded on use (about 20 files, 300 KB of them for SurveyJS).
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const root = new URL('../build/', import.meta.url).pathname;
const port = Number(process.argv[2] || 5199);
const types = {
    '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
    '.json': 'application/json', '.md': 'text/markdown', '.wasm': 'application/wasm', '.png': 'image/png',
    '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
};

createServer(async (request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
    if (/^\/v2(\/|$)/.test(path) && (!path.startsWith('/v2/_app/') || path === '/v2/_app/version.json')) {      // the preview of 2.0 was there
        response.writeHead(302, { location: path.slice(3) || '/' }).end();
        return;
    }
    let file = join(root, path);
    let status = 200;
    try {
        if (!file.startsWith(root) || (await stat(file)).isDirectory()) {
            throw new Error('not a file');
        }
    } catch {
        const version = /^\/(v1)(?=\/|$)/.exec(path)?.[1] ?? '';     // another version of the app (build-site.mjs)
        file = join(root, version, 'index.html');
        status = path.slice(version ? version.length + 1 : 0).startsWith('/_app/') || path.startsWith('/v2/_app/') ? 404 : 200;
    }
    response.writeHead(status, {
        'content-type': types[extname(file)] ?? 'application/octet-stream',
        'content-security-policy': "frame-ancestors 'none'",
        'x-frame-options': 'DENY',
    });
    response.end(await readFile(file));
}).listen(port, () => console.log(`build/ on http://localhost:${port}`));
