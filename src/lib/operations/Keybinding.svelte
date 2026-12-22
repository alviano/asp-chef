<script module>
    import {Option, Recipe} from "$lib/recipe";
    import {Utils} from "$lib/utils";

    const operation = "Keybinding";
    export const default_extra_options = {
        key: Option('K', "Key to listen for", "string"),
        case_sensitive: Option(false, "Whether the key should be treated as case-sensitive", "boolean"),
        output_predicate: Option("__key__", "Predicate to use for the output atom when the key is pressed", "predicate_name"),
    };

    const last_event = new Map();

    Recipe.register_operation_type(operation, async (input, options, index, id) => {
        if (options.output_predicate && last_event.has(id)) {
            const the_event = last_event.get(id);
            const atom = `${options.output_predicate}("${the_event[0]}",index(${index + 1}),${the_event[1]})`;
            return input.map(part => [...part, Utils.parse_atom(atom)]);
        } else {
            return input;
        }
    });
</script>

<script>
    import {Button, Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";
    import Operation from "$lib/Operation.svelte";
    import {onDestroy, onMount} from "svelte";
    import {keydown} from "dumbo-svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding
    } = $props();

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    function toggle_case_sensitive() {
        options.case_sensitive = !options.case_sensitive;
        edit();
    }

    function clear() {
        last_event.delete(id);
        edit();
    }

    onMount(() => {
        if (id !== undefined) {
            $keydown.unshift([id, (event) => {
                if (options.apply &&
                    (options.case_sensitive ? options.key === event.key : options.key.toUpperCase() === event.key.toUpperCase())) {
                    const date = new Date();
                    last_event.set(id, [options.key.replaceAll('"', '\\"'), `time(${date.getHours()}, ${date.getMinutes()}, ${date.getSeconds()})`]);
                    edit();
                    return true;
                }
            }]);
        }
    });

    onDestroy(() => {
        if (id !== undefined) {
            $keydown = $keydown.filter(key_value => key_value[0] !== id);
        }
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    <InputGroup>
        <InputGroupText style="width: 9em;">Key</InputGroupText>
        <Input bind:value={options.key} oninput={edit} />
        <Button style="width: 12em;" outline={!options.case_sensitive} onclick={toggle_case_sensitive}>Case sensitive</Button>
    </InputGroup>
    <InputGroup>
        <InputGroupText style="width: 9em;">Output predicate</InputGroupText>
        <Input bind:value={options.output_predicate} onchange={edit} placeholder="output predicate" />
        <Button title="Remove any emitted atom" style="width: 12em;" onclick={clear}>Clear</Button>
    </InputGroup>
</Operation>
