<script>
    import "billboard.js/dist/billboard.css";
    import * as billboard from "billboard.js/dist/billboard.pkgd";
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

    // the bundle with every type of chart is not an ES module: the development server and the build expose it differently
    const bb = billboard.bb ?? billboard.default?.bb ?? billboard.default;

    let chart = $state.raw();

    onMount(async () => {
        try {
            const configuration = await expand_configuration('Billboard.js', {part, index, configuration_atom, multistage});
            if (configuration === undefined) return;
            bb.generate({
                ...configuration,
                bindto: chart,
            });
        } catch (err) {
            report_error(err);
        }
    });
</script>

<div class="paper" data-theme="chef" bind:this={chart}></div>
