<script module>
    // the logic of the operation is in Store.logic.ts
    import * as logic from "./Store.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
</script>

<script>
    import {Button, Icon, Input} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import {Tooltip} from "dumbo-svelte";
    import {Utils} from "$lib/utils";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    async function copy_to_clipboard() {
        await navigator.clipboard.writeText(id);
        Utils.snackbar("ID ready to be pasted!");
    }
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <div class="options">
        <div class="option-row option-row-wide">
            <label for="{id}-store">ID, for Restore</label>
            <div class="option-control">
                <Input id="{id}-store" value={id} readonly data-testid="Store-id" />
                <Button size="sm" onclick={() => copy_to_clipboard()}>
                    <Tooltip value="Copy to clipboard" placement="top">
                        <Icon name="clipboard-plus" />
                    </Tooltip>
                </Button>
            </div>
        </div>
    </div>
</Operation>
