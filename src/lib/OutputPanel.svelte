<script>
    import CodeMirror from "$lib/CodeMirror.svelte";
    import {Button, Card, CardBody, CardHeader, CardTitle, Icon} from "$lib/ui";
    import {AutoHideBadge} from "dumbo-svelte";
    import Popover from "$lib/Popover.svelte";
    import {Utils} from "$lib/utils";
    import {consts} from "$lib/consts";
    import {Base64} from "js-base64";
    import {ui} from "$lib/state.svelte";
    import {Recipe} from "$lib/recipe";


    let { value = [], change_input = (_input) => {}, plain = false } = $props();

    let text_value = $derived(!ui.decode_output ? Utils.flatten_output(value) : value.map(model =>
        model.length === 0 ? 'EMPTY MODEL' :
        model.map(atom => atom.predicate !== '__base64__' ? atom.str + '.' : Base64.decode(atom.terms[0].string))
            .join('\n')).join('\n' + consts.SYMBOLS.MODELS_SEPARATOR +'\n'));
    let errors = $derived(ui.errors_at_index.map((value, index) => value ? `#${index + 1}. ${value}` : value).filter(value => value));
</script>

<Card class={['p-0', plain && 'plain-io']} data-testid="OutputPanel">
    {#if !plain}
    <CardHeader>
        <CardTitle>
            Output
            <span class="float-end">
                {#if errors.length > 0}
                    <Popover title="Errors in the Recipe">
                        {#snippet value()}
                            <div>
                                {#each errors as error, item_index (item_index)}
                                    <p><code>{error}</code></p>
                                {/each}
                            </div>
                        {/snippet}
                        <span class="me-3 count count-error">{errors.length} {errors.length === 1 ? 'error' : 'errors'}</span>
                    </Popover>
                {:else}
                    <span class="me-3 count">{value.length} {value.length === 1 ? 'model' : 'models'}</span>
                {/if}
                <Popover title="Set as input" value="Replace input with the current content in output.">
                    <Button size="sm" onclick={() => change_input(Utils.flatten_output(value, ''))}>
                        <Icon name="arrow-up-square" />
                    </Button>
                </Popover>
                <Popover title="Decode output" value="If active, Base64 encoded content in __base64__/1 instances is decoded.">
                    <Button size="sm" outline={!ui.decode_output} onclick={() => Recipe.toggle_decode_output()}>Decode</Button>
                </Popover>
            </span>
        </CardTitle>
    </CardHeader>
    {/if}
    <CardBody class="p-0">
        {#if !plain}<AutoHideBadge color="warning">readonly</AutoHideBadge>{/if}
        <div data-testid="OutputPanel-textarea">
            <CodeMirror label="Output" bind:value={text_value} readonly placeholder="NO MODELS" lineWrapping={true} />
            <pre class="d-test">{text_value}</pre>
        </div>
    </CardBody>
</Card>