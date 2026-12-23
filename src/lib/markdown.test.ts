import {describe, expect, it} from 'vitest';
import {load_markdown, render_inline_markdown, render_markdown, render_markdown_async} from '$lib/markdown.svelte';

// one module for the whole file: the first test sees it not loaded yet
describe('Markdown, loaded on first use', () => {
    it('renders nothing until the module is loaded (templates render again when it is)', () => {
        expect(render_markdown('# Title')).toBe('');
    });

    it('renders once loaded', async () => {
        await load_markdown();
        expect(render_markdown('# Title')).toContain('<h1>Title</h1>');
        expect(render_inline_markdown('*a*')).toBe('<em>a</em>');
    });

    it('loads the module if needed, with no script in the HTML', async () => {
        const html = await render_markdown_async('text <script>alert(1)</script><img src="x" onerror="alert(1)"> [link](javascript:alert(1))');
        const doc = new DOMParser().parseFromString(html, 'text/html');
        expect(doc.body.textContent).toContain('text');
        expect(doc.querySelector('script')).toBeNull();
        expect(doc.querySelector('[onerror]')).toBeNull();
        expect(doc.querySelector('a[href^="javascript"]')).toBeNull();
    });

    it('highlights ASP code', async () => {
        const html = await render_markdown_async('```asp\na :- b.\n```');
        expect(html).toContain('<pre');
        expect(html).toContain('class="hljs');
    });
});
