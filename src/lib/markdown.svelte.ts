// Markdown rendering (markdown-it, highlight.js, DOMPurify, from dumbo-svelte/markdown: about 0.9 MB) is loaded on
// first use, not at startup. Templates can render synchronously: they get '' until the module is loaded, and are
// rendered again when it is (the module is kept in a $state). Other code awaits `load_markdown()`.
import { consts } from '$lib/consts';

type MarkdownModule = typeof import('dumbo-svelte/markdown');

let markdown: MarkdownModule | null = $state(null);
let loading: Promise<MarkdownModule> | null = null;
let config: InstanceType<MarkdownModule['DOMPurifyConfig']> | null = null;

/** Load the Markdown module (once); resolves to it. */
export function load_markdown(): Promise<MarkdownModule> {
    // the theme of the code blocks (highlight.js) is loaded with the module
    loading ??= Promise.all([import('dumbo-svelte/markdown'), import('highlight.js/styles/atom-one-light.min.css')])
        .then(([module]) => {
            config = new module.DOMPurifyConfig(consts);
            markdown = module;
            return module;
        });
    return loading;
}

/** The Markdown module and the app's DOMPurify configuration, if loaded (starting the load otherwise). */
function loaded() {
    if (markdown === null) {
        load_markdown();
        return null;
    }
    return { module: markdown, config: config! };
}

/** Markdown to sanitized HTML; '' while the Markdown module is loading (templates are updated when it is ready). */
export function render_markdown(content: string): string {
    const md = loaded();
    return md ? md.module.render_markdown(content, md.config) : '';
}

export function render_inline_markdown(content: string): string {
    const md = loaded();
    return md ? md.module.render_inline_markdown(content, md.config) : '';
}

export function dom_purify(content: string): string {
    const md = loaded();
    return md ? md.module.dom_purify(content, md.config) : '';
}

/** Markdown to sanitized HTML, loading the Markdown module if needed. */
export async function render_markdown_async(content: string): Promise<string> {
    const module = await load_markdown();
    return module.render_markdown(content, config!);
}
