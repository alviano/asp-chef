<script>
    import {Canvas} from 'fabric';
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

    let canvas;
    let chart = $state.raw();
    let height = $state.raw(400);
    let style = $state.raw('');

    onMount(async () => {
        try {
            const configuration = await expand_configuration('Fabric.js', {part, index, configuration_atom, multistage});
            if (configuration === undefined) return;
            canvas = new Canvas(chart);
            await canvas.loadFromJSON({ objects: configuration.objects });
            if (configuration.dimensions !== undefined) {
                canvas.setDimensions(configuration.dimensions);
            }
            if (configuration.height !== undefined) {
                height = configuration.height;
            }
            if (configuration.style !== undefined) {
                style = configuration.style;
            }
            if (configuration.debug === true) {
                console.log(canvas.toJSON());
            }
            canvas.renderAll();
        } catch (err) {
            report_error(err);
        }
    });
</script>

<div class="paper" data-theme="chef" style="height: {height}px;">
    <canvas bind:this={chart} style={style}></canvas>
</div>

