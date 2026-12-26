<script>
    import {TabulatorFull as Tabulator} from 'tabulator-tables';
    import 'tabulator-tables/dist/css/tabulator.min.css';
    import {onMount} from 'svelte';
    import {DateTime} from "luxon";
    import {Button} from "$lib/ui";
    import XLSX from "xlsx";
    import jsPDF from "jspdf";
    import {applyPlugin} from "jspdf-autotable";
    import {view_errors} from "$lib/view_errors.svelte";
    import {expand_configuration} from "$lib/view_template";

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
        try {
            const configuration = await expand_configuration('Tabulator', {part, index, configuration_atom, multistage});
            if (configuration === undefined) return;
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
