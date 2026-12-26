<script>
    import {View, parse, loader, Warn} from 'vega';
    import {expressionInterpreter} from 'vega-interpreter';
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
            Utils.snackbar(`Unexpected predicate ${atom.predicate}/${atom.terms.length} in #${index + 1}. Vega`, {color: 'warning'});
            return;
        }
        atom = atom.terms[0];
        if (atom.string === undefined) {
            Utils.snackbar(`Unexpected non-string argument in #${index + 1}. Vega`, {color: 'warning'});
            return;
        }

        try {
            const content = Base64.decode(atom.string);
            const expanded_content = await Utils.expand_mustache_queries(part, content, index, multistage);
            const configuration = await Utils.parse_relaxed_json(expanded_content);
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

<div class="chart" bind:this={chart}>
</div>

<style>
    div.chart {
        margin: 5px;
    }
</style>
