<script>
    import {Button, Card, CardBody, CardHeader, CardTitle, Icon} from "$lib/ui";
    import {consts} from "$lib/consts";
    import {keydown} from "dumbo-svelte";
    import Popover from "$lib/Popover.svelte";
    import {Utils} from "$lib/utils";
    import CodeMirror from "$lib/CodeMirror.svelte";
    import {onDestroy, onMount} from "svelte";
    import {v4 as uuidv4} from "uuid";
    import {ui} from "$lib/state.svelte";
    import {Recipe} from "$lib/recipe";

    // named input_value here: Popover content below is a snippet named `value`
    let { value: input_value = $bindable(), plain = false } = $props();  // plain: in a page, only the editor

    let editor = $state();

    const keydown_uuid = uuidv4();

    function clear_input() {
        Utils.confirm({
            message: "Remove input content?",
            onconfirm: () => {
                input_value = '';
            }
        })
    }

    const number_of_models = $derived(input_value.split(consts.SYMBOLS.MODELS_SEPARATOR).length);

    onMount(() => {
        $keydown.push([keydown_uuid, (event) => {
            if (event.uKey === 'I') {
                editor.focus();
                Utils.snackbar("Focus on Input...");
                return true;
            }
        }]);
    });

    onDestroy(() => {
        $keydown = $keydown.filter(key_value => key_value[0] !== keydown_uuid);
    });
</script>

<Card class={['p-0', plain && 'plain-io']} data-testid="InputPanel">
    {#if !plain}
    <CardHeader>
        <CardTitle>
            Input
            <span class="float-end">
                <span class="me-3 count">{number_of_models} {number_of_models === 1 ? 'model' : 'models'}</span>
                <Popover title="Clear input" value="Remove input content.">
                    <Button size="sm" color="danger" onclick={clear_input}><Icon name="trash" /></Button>
                </Popover>
                <Popover title="Encode input" value="If active, the input is Base64 encoded as a single fact.">
                    <Button size="sm" outline={!ui.encode_input} onclick={() => Recipe.toggle_encode_input()}>Encode</Button>
                </Popover>
            </span>
        </CardTitle>
    </CardHeader>
    {/if}
    <CardBody class="p-0">
        <Popover block placement="left" title="Input panel">
            {#snippet value()}
                <div>
                    <p>Provide one or more models separated by {consts.SYMBOLS.MODELS_SEPARATOR}</p>
                    <p>Jump to this textarea with the keybinding <code>I</code></p>
                </div>
            {/snippet}
            <div data-testid="InputPanel-textarea">
                <CodeMirror label="Input" bind:this={editor} bind:value={input_value}
                            placeholder={plain ? 'Input' : `One or more models separated by ${consts.SYMBOLS.MODELS_SEPARATOR}\n\nDON'T KNOW HOW TO USE ASP CHEF?!?\nHave a look at our tutorials and examples at\n    ${consts.DOMAIN}/s/`}
                            lineWrapping={true}
                />
                <pre class="d-test">{input_value}</pre>
            </div>
        </Popover>
    </CardBody>
</Card>
