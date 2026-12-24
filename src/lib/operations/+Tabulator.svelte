<script>
    import {TabulatorFull as Tabulator} from 'tabulator-tables';
    import 'tabulator-tables/dist/css/tabulator.min.css';
    import {onMount} from 'svelte';
    import {Utils} from "$lib/utils.js";
    import {Base64} from "js-base64";
    import {DateTime} from "luxon";
    import {Button} from "$lib/ui";
    import XLSX from "xlsx";
    import jsPDF from "jspdf";
    import {applyPlugin} from "jspdf-autotable";
    import {view_errors} from "$lib/view_errors.svelte";

    let {
        part,
        index,
        configuration_atom,
        multistage
    } = $props();

    const report_error = view_errors(() => index);

    let table = $state.raw();
    let tabulator = $state.raw();
    let download = $state.raw();

    onMount(async () => {
        let atom = configuration_atom;
        if (atom.terms.length !== 1) {
            Utils.snackbar(`Unexpected predicate ${atom.predicate}/${atom.terms.length} in #${index + 1}. Tabulator`, {color: 'warning'});
            return;
        }
        atom = atom.terms[0];
        if (atom.string === undefined) {
            Utils.snackbar(`Unexpected non-string argument in #${index + 1}. Tabulator`, {color: 'warning'});
            return;
        }

        try {
            const content = Base64.decode(atom.string);
            const expanded_content = await Utils.expand_mustache_queries(part, content, index, multistage);
            const configuration = await Utils.parse_relaxed_json(expanded_content);
            applyPlugin(jsPDF);
            configuration.dependencies = {
                ...(configuration.dependencies || {}),
                XLSX: XLSX,
                jspdf: jsPDF,
                DateTime: DateTime,
            }
            if (configuration.download) {
                download = Array.isArray(configuration.download) ? configuration.download : [configuration.download];
                configuration.download = undefined;
            }
            tabulator = new Tabulator(table, configuration);
        } catch (err) {
            report_error(err);
        }
    });
</script>

{#if download}
    <div class="mb-1">
        {#each download as download_config, item_index (item_index)}
            <Button class="me-1" color={download_config.color || 'secondary'}
                onclick={() => tabulator.download(download_config.format || "csv", download_config.filename || `data.${download_config.format || "csv"}`, download_config.options || {})}>
                {download_config.label || `Download ${download_config.format}`}
            </Button>
        {/each}
    </div>
{/if}

<div class="paper" data-theme="chef" bind:this={table}></div>
