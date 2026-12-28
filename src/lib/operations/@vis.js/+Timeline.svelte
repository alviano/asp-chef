<script>
    import { Timeline } from 'vis-timeline/standalone';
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
            const configuration = await expand_configuration('@vis.js/Timeline', {part, index, configuration_atom, multistage});
            if (configuration === undefined) return;
            const timeline = new Timeline(chart, configuration.items, configuration.options || {});
            if (configuration.groups) {
                timeline.setGroups(configuration.groups);
            }
        } catch (err) {
            report_error(err);
        }
    });
</script>

<div class="paper" data-theme="chef" bind:this={chart}>
</div>
