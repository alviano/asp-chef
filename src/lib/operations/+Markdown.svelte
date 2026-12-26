<script>
    import {onMount, tick} from "svelte";
    import {Utils} from "$lib/utils";
    import renderMathInElement from 'katex/dist/contrib/auto-render.mjs';
    import 'katex/dist/katex.min.css';
    import QRious from "qrious";
    import {view_errors} from "$lib/view_errors.svelte";
    import {expand_template} from "$lib/view_template";

    let {
        part,
        index,
        configuration_atom,
        multistage
    } = $props();

    const report_error = view_errors(() => index);

    let output_div = $state();

    onMount(async () => {
        if (!output_div) {
            return;
        }
        try {
            const expanded_content = await expand_template('Markdown', {part, index, configuration_atom, multistage});
            if (expanded_content === undefined) return;
            output_div.innerHTML = await Utils.render_markdown_async(expanded_content);  // render_markdown sanifies the content
        } catch (err) {
            report_error(err);
        }
        await tick();
        renderMathInElement(output_div, {
            delimiters: [
                {left: '\\(', right: '\\)', display: false},
                {left: '\\[', right: '\\]', display: true},
            ],
        });
        Array.from(output_div.getElementsByTagName('pre')).forEach(Utils.add_copy_button);
        Array.from(output_div.getElementsByTagName('a'))
            // qrcode/1 is expanded to a relative link (see Utils.expand_mustache_queries): match the attribute, not the
            // resolved URL, which depends on the port of the server
            .filter(element => element.getAttribute('href') === 'qrcode')
            .forEach(element => {
                const content = element.text;
                element.innerHTML = "";
                element.removeAttribute("href");
                element.removeAttribute("target");
                const image = document.createElement('img');
                image.className = 'qrcode';
                image.alt = content;
                image.src = new QRious({value: content, size: 200, level: 'L', padding: 0}).toDataURL('image/jpeg');
                element.appendChild(image);
            });
    });
</script>

<div bind:this={output_div} class="p-2 output">
</div>

<style>
    .output :global(td), .output :global(th) {
        border: 1px solid #ddd;
        padding: 8px;
    }

    .output :global(tr:nth-child(even)) {
        background-color: #f2f2f2;
    }

    .output :global(tr:hover) {
        background-color: #ddd;
    }

    .output :global(th) {
        padding-top: 12px;
        padding-bottom: 12px;
        text-align: left;
        background-color: #666;
        color: white;
    }
</style>