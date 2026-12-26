<script>
    import ApexCharts from 'apexcharts';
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
            const configuration = await expand_configuration('ApexCharts', {part, index, configuration_atom, multistage});
            if (configuration === undefined) return;
            await (new ApexCharts(chart, configuration)).render();
        } catch (err) {
            report_error(err);
        }
    });
</script>

<div class="chart paper" data-theme="chef" bind:this={chart}>
</div>

<style>
    div.chart {
        margin: 5px;
    }
</style>
