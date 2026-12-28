<script>
    // Opens an example of the documentation (static/doc/examples)
    import {page} from "$app/state";
    import {resolve} from "$app/paths";
    import {encode_example} from "$lib/core/doc_examples";
    import {Recipe} from "$lib/recipe";

    async function open(name) {
        const response = await fetch(`${resolve('/')}doc/examples/${encodeURI(name)}.json`);
        // for a file that is not there, the site gives its page
        if (!response.ok || !response.headers.get('content-type')?.includes('json')) {
            throw new Error('There is no example with this name.');
        }
        const example = await response.json();
        await Recipe.load_operation_components();
        location.replace(`${resolve('/')}#${encode_example(example, operation => Recipe.operation_default_options(operation))}`);
    }

    const opening = open(page.params.name);     // not in the template, which would track the state read by it
</script>

{#await opening}
    Loading the example...
{:catch error}
    <p class="m-3">{error.message} <a href={resolve('/docs')}>Documentation</a></p>
{/await}
