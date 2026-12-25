<script>
    import { Graph2d } from 'vis-timeline/standalone';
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
            Utils.snackbar(`Unexpected predicate ${atom.predicate}/${atom.terms.length} in #${index + 1}. @vis.js/Graph2d`, {color: 'warning'});
            return;
        }
        atom = atom.terms[0];
        if (atom.string === undefined) {
            Utils.snackbar(`Unexpected non-string argument in #${index + 1}. @vis.js/Graph2d`, {color: 'warning'});
            return;
        }

        try {
            const content = Base64.decode(atom.string);
            const expanded_content = await Utils.expand_mustache_queries(part, content, index, multistage);
            const configuration = {
                items: [],
                groups: [],
                options: {},
                ...(await Utils.parse_relaxed_json(expanded_content))
            };

            new Graph2d(chart, configuration.items, configuration.groups, configuration.options);
        } catch (err) {
            report_error(err);
        }
    });
</script>

<div class="paper" data-theme="chef" bind:this={chart}>
</div>
