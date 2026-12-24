<script module>
    // the logic of the operation is in OutputEncodedContent.logic.ts
    import * as logic from "./OutputEncodedContent.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import Operation from "$lib/Operation.svelte";
    import HeightGrip from "$lib/HeightGrip.svelte";
    import Options from "$lib/Options.svelte";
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

    function edit_and_refresh() {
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

    const fields = $derived([
        {key: 'predicate', label: 'Predicate', help: "Its atoms contain the text to show", placeholder: 'predicate', testid: 'OutputEncodedContent-predicate'},
        {key: 'echo', label: 'Keep encoded content', help: "Leaves the encoded atom in the output"},
        {key: 'readable_names', label: 'Readable names', help: "Short names for the variables of compiled programs", testid: 'OutputEncodedContent-readable'},
        {key: 'minizinc', label: 'MiniZinc names', help: "Short names that are valid in MiniZinc", disabled: !readableOn()},
    ]);
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <Options {id} bind:options defaults={default_extra_options} {fields} onedit={edit_and_refresh} />
    {#snippet output()}
        <div  style="height: {options.height}px; overflow-y: auto" data-testid="OutputEncodedContent-textarea">
            <AutoHideBadge color="warning">readonly</AutoHideBadge>
            {#key viewKey}
                <CodeMirror value={displayOutput} readonly placeholder="NO CONTENT" lineWrapping={true} />
            {/key}
            <pre class="d-test">{displayOutput}</pre>
        </div>
        <HeightGrip bind:height={options.height} usual={default_extra_options.height.default} onedit={edit} readonly={options.readonly} />
    {/snippet}
</Operation>
