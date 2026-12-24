<script>
    import "billboard.js/dist/billboard.css";
    import * as billboard from "billboard.js/dist/billboard.pkgd";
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

    // the bundle with every type of chart is not an ES module: the development server and the build expose it differently
    const bb = billboard.bb ?? billboard.default?.bb ?? billboard.default;

    let chart = $state.raw();

    onMount(async () => {
        let atom = configuration_atom;
        if (atom.terms.length !== 1) {
            Utils.snackbar(`Unexpected predicate ${atom.predicate}/${atom.terms.length} in #${index + 1}. Billboard.js`, {color: 'warning'});
            return;
        }
        atom = atom.terms[0];
        if (atom.string === undefined) {
            Utils.snackbar(`Unexpected non-string argument in #${index + 1}. Billboard.js`, {color: 'warning'});
            return;
        }

        try {
            const content = Base64.decode(atom.string);
            const expanded_content = await Utils.expand_mustache_queries(part, content, index, multistage);
            const configuration = await Utils.parse_relaxed_json(expanded_content);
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
