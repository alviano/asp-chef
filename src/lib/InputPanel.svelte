<script>
    import {Button, Card, CardBody, CardHeader, CardTitle} from "$lib/ui";
    import {consts} from "$lib/consts";
    import {keydown} from "dumbo-svelte";
    import Popover from "$lib/Popover.svelte";
    import {Utils} from "$lib/utils";
    import CodeMirror from "$lib/CodeMirror.svelte";
    import {onDestroy, onMount} from "svelte";
    import {v4 as uuidv4} from "uuid";
    import {clear_input, edit_input} from "$lib/history.svelte";
    import {ui} from "$lib/state.svelte";
    import {Recipe} from "$lib/recipe";
    import {is_phone, show_part} from "$lib/phone.svelte";
    import {shift} from "$lib/shift.svelte";
    import {recipe} from "$lib/stores";
    import {position_of, show_line} from "$lib/places.svelte";
    import PlaceGrip from "$lib/PlaceGrip.svelte";
    import PlaceMenu from "$lib/PlaceMenu.svelte";

    // named input_value here: Popover content below is a snippet named `value`
    let { value: input_value = $bindable(), plain = false } = $props();  // plain: in a page, only the editor

    let editor = $state();

    const keydown_uuid = uuidv4();

    let pointed = $state(false);

    function ask_to_clear() {
        Utils.confirm({
            message: "Remove input content?",
            onconfirm: clear_input,
        })
    }

    const commands = $derived([{label: 'Clear input', icon: 'trash', danger: true, onclick: ask_to_clear,
        ...!is_phone() && !ui.readonly_ingredients && {note: 'Shift+click',
            help: 'Faster: hold Shift, and click on the bin that replaces the button of this menu.'}}]);

    // who is writing goes on writing after a click on the title
    function press_title(event) {
        if (editor?.has_focus() && !event.target.closest('button, [role="menu"]')) {
            event.preventDefault();
        }
    }

    const number_of_models = $derived(input_value.split(consts.SYMBOLS.MODELS_SEPARATOR).length);

    onMount(() => {
        $keydown.push([keydown_uuid, (event) => {
            if (event.uKey === 'I') {
                void show_part('input').then(() => editor.focus());
                Utils.snackbar("Focus on Input...");
                return true;
            }
        }]);
    });

    onDestroy(() => {
        $keydown = $keydown.filter(key_value => key_value[0] !== keydown_uuid);
    });

    // where it is on the page, if it is not there in the editor
    const note = $derived(ui.input_place !== 'recipe' && !ui.readonly_ingredients ? position_of('input', $recipe) : undefined);
</script>

<Card data-panel="input" class={['p-0', plain && 'plain-io']} data-testid="InputPanel">
    {#if !plain}
    <CardHeader class="shift-area" role="presentation" onmousedown={press_title} onpointerleave={() => { pointed = false; }}
                onpointerover={(event) => { shift.down ||= event.shiftKey; pointed = true; }}>
        <CardTitle>
            {#if ui.input_place === 'recipe'}<PlaceGrip panel="input" named />{:else}Input{/if}
            <span class="float-end">
                <span class="me-3 count">{number_of_models} {number_of_models === 1 ? 'model' : 'models'}</span>
                <Popover title="Add a model" value="A line with {consts.SYMBOLS.MODELS_SEPARATOR}, that separates two models, where the cursor is.">
                    <Button size="sm" outline aria-label="Add a model" disabled={ui.encode_input} onclick={() => editor.insert_line(consts.SYMBOLS.MODELS_SEPARATOR)}>{consts.SYMBOLS.MODELS_SEPARATOR}</Button>
                </Popover>
                <Popover title="Encode input" value="If active, the input is Base64 encoded as a single fact.">
                    <Button size="sm" outline={!ui.encode_input} onclick={() => edit_input(() => Recipe.toggle_encode_input())}>Encode</Button>
                </Popover>
                <PlaceMenu panel="input" {commands} {pointed} clear={ui.readonly_ingredients ? undefined : clear_input} />
            </span>
        </CardTitle>
    </CardHeader>
    {#if note}
        <button type="button" class="place-note" title="Go there" onclick={() => show_line('input')}>On the page: after #{note}. {$recipe[note - 1].operation}</button>
    {/if}
    {/if}
    <CardBody class="p-0">
        <Popover block placement="left" title="Input panel">
            {#snippet value()}
                <div>
                    <p>Provide one or more models separated by {consts.SYMBOLS.MODELS_SEPARATOR}, or a program to start with one of its models</p>
                    <p>Jump to this textarea with the keybinding <code>I</code></p>
                </div>
            {/snippet}
            <div data-testid="InputPanel-textarea">
                <CodeMirror asp={!ui.encode_input} label="Input" bind:this={editor} bind:value={() => input_value, (text) => edit_input(() => { input_value = text; })}
                            placeholder={plain ? 'Input' : `One or more models separated by ${consts.SYMBOLS.MODELS_SEPARATOR}, or a program to start with one of its models`}
                            lineWrapping={true}
                />
                <pre class="d-test">{input_value}</pre>
            </div>
        </Popover>
    </CardBody>
</Card>
