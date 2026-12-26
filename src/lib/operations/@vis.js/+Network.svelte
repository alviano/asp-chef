<script>
    import { Network } from 'vis-network/standalone';
    import {onMount} from "svelte";
    import {view_errors} from "$lib/view_errors.svelte";
    import {expand_configuration} from "$lib/view_template";

    let {
        part,
        index,
        configuration_atom,
        multistage,
        height
    } = $props();

    const report_error = view_errors(() => index);

    let chart = $state.raw();

    onMount(async () => {
        try {
            const configuration = await expand_configuration('@vis.js/Network', {part, index, configuration_atom, multistage});
            if (configuration === undefined) return;
            new Network(chart, configuration.data, configuration.options || {});
        } catch (err) {
            report_error(err);
        }
    });
</script>

<div class="paper" data-theme="chef" bind:this={chart} style="height: {height}px;">
</div>
