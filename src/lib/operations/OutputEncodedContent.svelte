<script module>
    // the logic of the operation is in OutputEncodedContent.logic.ts
    import * as logic from "./OutputEncodedContent.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Option} from "$lib/recipe";
    import {Button, Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";
    import Operation from "$lib/Operation.svelte";
    import {onDestroy, onMount} from "svelte";
    import CodeMirror from "$lib/CodeMirror.svelte";
    import {AutoHideBadge} from "dumbo-svelte";
    import {consts} from "$lib/consts";
    import {Base64} from "js-base64";
    import {readable} from "$lib/operations/@dumbo/sdlDisplay";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    let rawOutput = '';
    let displayOutput = $state.raw('');
    let viewKey = $state.raw(0);

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    // Missing key (old recipes) counts as on — same as the Option default.
    function readableOn() {
        return options.readable_names !== false;
    }

    function refreshDisplay() {
        if (!readableOn() || !rawOutput) {
            displayOutput = rawOutput;
        } else {
            try {
                const target = options.minizinc ? 'minizinc' : 'asp';
                displayOutput = rawOutput
                    .split(consts.SYMBOLS.MODELS_SEPARATOR)
                    .map((part) => readable(part, target))
                    .join(consts.SYMBOLS.MODELS_SEPARATOR);
            } catch (error) {
                console.error(error);
                displayOutput = rawOutput;
            }
        }
        viewKey += 1;
    }

    function toggleReadable() {
        options.readable_names = !readableOn();
        edit();
        refreshDisplay();
    }

    function toggleMiniZinc() {
        options.minizinc = !options.minizinc;
        edit();
        refreshDisplay();
    }

    onMount(() => {
        Recipe.show_in_view(id, (input) => {
            rawOutput = input.map(model => model.filter(atom => atom.predicate === options.predicate).map(atom => {
                return Base64.decode(atom.terms[0].string);
            }).join('\n')).join(consts.SYMBOLS.MODELS_SEPARATOR);
            refreshDisplay();
        });
    });

    onDestroy(() => {
        Recipe.hide_view(id);
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText>Height</InputGroupText>
        <Input type="number"
               bind:value={options.height}
               min="20"
               step="20"
               oninput={edit}
        />
        <InputGroupText>Predicate</InputGroupText>
        <Input type="text" placeholder="predicate" bind:value={options.predicate} oninput={edit} data-testid="OutputEncodedContent-predicate" />
        <Button outline={!options.echo} onclick={() => { options.echo = !options.echo; edit(); }}>Echo</Button>
        <Button outline={!readableOn()} onclick={toggleReadable} data-testid="OutputEncodedContent-readable">Readable</Button>
        <Button outline={!options.minizinc} disabled={!readableOn()} onclick={toggleMiniZinc}>MiniZinc</Button>
    </InputGroup>
    {#snippet output()}
        <div  style="height: {options.height}px; overflow-y: auto" data-testid="OutputEncodedContent-textarea">
            <AutoHideBadge color="warning">readonly</AutoHideBadge>
            {#key viewKey}
                <CodeMirror value={displayOutput} readonly placeholder="NO CONTENT" lineWrapping={true} />
            {/key}
            <pre class="d-test">{displayOutput}</pre>
        </div>
    {/snippet}
</Operation>
