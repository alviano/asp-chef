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
    import {Utils} from "$lib/utils";
    import {Base64} from "js-base64";
    import {onMount} from "svelte";
    import newUniqueId from 'locally-unique-id-generator';
    import {view_errors} from "$lib/view_errors.svelte";

    let {
        part,
        index,
        configuration_atom,
        multistage
    } = $props();

    const report_error = view_errors(() => index);

    const container_id = newUniqueId();

    onMount(async () => {
        let atom = configuration_atom;
        if (atom.terms.length !== 1) {
            Utils.snackbar(`Unexpected predicate ${atom.predicate}/${atom.terms.length} in #${index + 1}. TreeSpider`, {color: 'warning'});
            return;
        }
        atom = atom.terms[0];
        if (atom.string === undefined) {
            Utils.snackbar(`Unexpected non-string argument in #${index + 1}. TreeSpider`, {color: 'warning'});
            return;
        }

        try {
            const content = Base64.decode(atom.string);
            const expanded_content = await Utils.expand_mustache_queries(part, content, index, multistage);
            const configuration = await Utils.parse_relaxed_json(expanded_content);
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
