<script>
    import {Chart} from 'chart.js/auto';
    import {Utils} from "$lib/utils";
    import {Base64} from "js-base64";
    import {onMount} from "svelte";
    import {view_errors} from "$lib/view_errors.svelte";

    let {
        part,
        index,
        configuration_atom,
        multistage
    } = $props();

    const report_error = view_errors(() => index);

    let chart = $state.raw();

    onMount(async () => {
        let atom = configuration_atom;
        if (atom.terms.length !== 1) {
            Utils.snackbar(`Unexpected predicate ${atom.predicate}/${atom.terms.length} in #${index + 1}. Chart.js`, {color: 'warning'});
            return;
        }
        atom = atom.terms[0];
        if (atom.string === undefined) {
            Utils.snackbar(`Unexpected non-string argument in #${index + 1}. Chart.js`, {color: 'warning'});
            return;
        }

        try {
            const content = Base64.decode(atom.string);
            const expanded_content = await Utils.expand_mustache_queries(part, content, index, multistage);
            const configuration = await Utils.parse_relaxed_json(expanded_content);
            if (configuration.options && configuration.options.plugins && configuration.options.plugins.tooltip && configuration.options.plugins.tooltip.callbacks) {
                for (const key of Object.keys(configuration.options.plugins.tooltip.callbacks)) {
                    const field = configuration.options.plugins.tooltip.callbacks[key];
                    configuration.options.plugins.tooltip.callbacks[key] = (item) => {
                        return item.raw[field];
                    }
                }
            }
            new Chart(chart, configuration);
        } catch (err) {
            report_error(err);
        }
    });
</script>

<div class="paper" data-theme="chef">
    <canvas bind:this={chart}></canvas>
</div>
