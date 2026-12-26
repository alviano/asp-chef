<script module>
    import TreeSpider from 'treespider';

    // TreeSpider loads its font (Lato) from Google, which would receive the address of every visitor: it is served by
    // the app instead (see the imports below). Other fonts are loaded only if the configuration asks for them (font_link).
    const load_font = TreeSpider.prototype['loadFont'];
    TreeSpider.prototype['loadFont'] = function () {
        if (this.options.font_link) {
            load_font.call(this);
        }
    };
</script>

<script>
    import 'treespider/dist/css/treeSpider.css';
    import '@fontsource/lato/400.css';
    import '@fontsource/lato/700.css';
    import {onMount} from "svelte";
    import newUniqueId from 'locally-unique-id-generator';
    import {view_errors} from "$lib/view_errors.svelte";
    import {expand_configuration} from "$lib/view_template";

    let {
        part,
        index,
        configuration_atom,
        multistage
    } = $props();

    const report_error = view_errors(() => index);

    const container_id = newUniqueId();

    onMount(async () => {
        try {
            const configuration = await expand_configuration('TreeSpider', {part, index, configuration_atom, multistage});
            if (configuration === undefined) return;
            new TreeSpider({
                font_link: '',
                ...configuration,
                targetContainer: `#${container_id}`,
            });
        } catch (err) {
            report_error(err);
        }
    });
</script>

<div class="chart paper" data-theme="chef" id={container_id}>
</div>

<style>
    div.chart {
        margin: 5px;
    }
</style>
