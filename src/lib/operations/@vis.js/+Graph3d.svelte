<script module>
    import { Graph3d } from 'vis-graph3d/standalone';

    /** @this {any} replaces Graph3d.prototype._onMouseUp */
    function mouse_up(event) {
        this.frame.style.cursor = "auto";
        this.leftButtonDown = false;
        document.removeEventListener("mousemove", this.onmousemove);
        document.removeEventListener("mouseup", this.onmouseup);
        if (event) {
            event.preventDefault();
        }
    }

    Graph3d.prototype._onMouseUp = mouse_up;
</script>

<script>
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
            const configuration = await expand_configuration('@vis.js/Graph3d', {part, index, configuration_atom, multistage});
            if (configuration === undefined) return;
            new Graph3d(chart, configuration.data || [], configuration.options || {});
        } catch (err) {
            report_error(err);
        }
    });
</script>

<div class="paper" data-theme="chef" bind:this={chart}>
</div>
