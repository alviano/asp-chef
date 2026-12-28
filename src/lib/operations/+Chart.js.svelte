<script>
    import {Chart} from 'chart.js/auto';
    import {onMount} from "svelte";
    import {view_errors} from "$lib/view_errors.svelte";
    import {expand_configuration} from "$lib/view_template";

    let {
        part,
        index,
        configuration_atom,
        multistage
    } = $props();

    const report_error = view_errors(() => index);

    let chart = $state.raw();

    onMount(async () => {
        try {
            const configuration = await expand_configuration('Chart.js', {part, index, configuration_atom, multistage});
            if (configuration === undefined) return;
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
