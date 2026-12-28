<script>
    import {View, parse, loader, Warn} from 'vega';
    import {expressionInterpreter} from 'vega-interpreter';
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
            const configuration = await expand_configuration('Vega', {part, index, configuration_atom, multistage});
            if (configuration === undefined) return;
            // the expressions, which come from the recipe, are interpreted: they do not become code of the page
            new View(parse(configuration, undefined, {ast: true}), {
              expr: expressionInterpreter,
              loader: loader({baseURL: configuration.baseURL || 'https://vega.github.io/vega/'}),
              logLevel: Warn,
              renderer: 'svg'
            }).initialize(chart).hover().run();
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
