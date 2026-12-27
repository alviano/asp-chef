<script>
    import { Graph2d } from 'vis-timeline/standalone';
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
            const given = await expand_configuration('@vis.js/Graph2d', {part, index, configuration_atom, multistage});
            if (given === undefined) return;
            const configuration = {
                items: [],
                groups: [],
                options: {},
                ...given
            };

            new Graph2d(chart, configuration.items, configuration.groups, configuration.options);
        } catch (err) {
            report_error(err);
        }
    });
</script>

<div class="paper" data-theme="chef" bind:this={chart}>
</div>
