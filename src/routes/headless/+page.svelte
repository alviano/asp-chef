<script>
    import {Utils} from "$lib/utils";
    import {Recipe} from "$lib/recipe";
    import {consts} from "$lib/consts";
    import {Base64} from "js-base64";

    // clingo runs in the web worker of Utils, as in the app (a copy loaded from a CDN was never used)
    async function load_operations_and_clingo() {
        Utils.preload_clingo();     // together with the operations: process waits for it
        await Recipe.load_operation_components();
    }

    async function process() {
        if (location.hash.length > 1) {
            let data;
            try {
                const [replacement, recipe] = location.hash.slice(1).split(';');
                const replace = Utils.uncompress(replacement);
                data = Recipe.deserialize(recipe);
                data.input = replace.input;
            } catch {
                data = Recipe.deserialize(location.hash.slice(1));
            }

            const output = await Recipe.process(data.input || '', data.encode_input);
            return !data.decode_output ? Utils.flatten_output(output) : output.map(model =>
                model.map(atom => atom.predicate !== '__base64__' ? `${atom.str}.` : Base64.decode(atom.terms[0].string)).join('\n'))
                .join(consts.SYMBOLS.MODELS_SEPARATOR);
        }
    }

    // started here, not in the template: processing reads and writes state (e.g., ui.errors_at_index), which would
    // become a dependency of the {#await} block and restart the processing at each update
    const loading = load_operations_and_clingo();
    const processing = loading.then(process);
</script>


{#await loading}
    Loading...
{:then _}
    {#await processing}
    Processing...
    {:then output}
        <pre data-testid="Headless-output">{output}</pre>
    {:catch error}
        <pre data-testid="Headless-error">Cannot run the recipe of this link: {String(error)}</pre>
    {/await}
{/await}
