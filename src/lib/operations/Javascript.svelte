<script module>
    // the logic of the operation is in Javascript.logic.ts
    import * as logic from "./Javascript.logic";

    const operation = logic.operation;
    export const default_extra_options = logic.default_extra_options;
    const TYPES = logic.TYPES;
</script>

<script>
    import {Recipe} from "$lib/recipe";
    import {Utils} from "$lib/utils";
    import {Button, Input, InputGroup, InputGroupText} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import CodeMirror from "$lib/CodeMirror.svelte";
    import {onDestroy, onMount} from "svelte";
    import Popover from "$lib/Popover.svelte";
    import {AutoHideBadge} from "dumbo-svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding,
        remote_name = undefined
    } = $props();

    function edit() {
        Recipe.edit_operation(id, index, options);
    }

    let the_options = $state.raw([]);
    let name = $state.raw('');
    let doc = $state.raw('');
    let show_remote_code = $state.raw(false);

    function change_option(option, value) {
        options.options[option] = value;
        edit();
    }

    // the value of a bool option: "true" is true, anything else (e.g., "false" or no value) is false
    function to_bool(value) {
        return typeof value === "boolean" ? value : String(value ?? "").trim().toLowerCase() === "true";
    }

    function set_options(describe) {
        the_options = describe.map(option => {
            const [name, type, placeholder, value] = Utils.split_with_limit(option, '|', 4);
            if (!(name in options.options)) {
                options.options[name] = type !== "bool" ? value : to_bool(value);
            } else if (type === "bool" && typeof options.options[name] !== "boolean") {
                options.options[name] = to_bool(options.options[name]);
            }
            return {
                name,
                type: TYPES.includes(type) ? type : "text",
                placeholder,
                default: type !== "bool" ? value : to_bool(value)
            };
        });
    }

    async function listener() {
        try {
            // the recipe waits for this: the same time limit as the execution
            let describe = await Utils.worker_run(options.code, [], "DESCRIBE", Utils.clingo_timeout);
            name = describe.name;
            doc = describe.doc;
            if ("options" in describe) {
                describe = describe.options;
            }
            set_options(describe);
        } catch (error) {
            console.log("Error in Javascript DESCRIBE:", index, error);
        }
    }

    function toggle_show_remote_code() {
        show_remote_code = !show_remote_code;
    }

    onMount(async () => {
        if (remote_name) {
            const remote = Recipe.get_remote_javascript_operation(remote_name);
            name = remote.name;
            doc = remote.doc;
            if (options) {
                options.code = remote.code;
                set_options(remote.options);
                edit();
            }
        } else {
            Recipe.show_in_view(id, listener);
        }
    });

    onDestroy(() => {
        if (remote_name === undefined) {
            Recipe.hide_view(id);
        }
    });
</script>

<Operation {id} operation={remote_name || operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    {#snippet description()}
        <div >
            {#if remote_name}
                {@html Utils.render_markdown(doc)}
            {/if}
        </div>
    {/snippet}
    {#if !remote_name}
        <InputGroup>
            <InputGroupText>Height</InputGroupText>
            <Input type="number"
                   bind:value={options.height}
                   min="20"
                   step="20"
                   oninput={edit}
            />
        </InputGroup>
    {/if}
    {#if remote_name}
        <InputGroup>
            <Button block outline={!show_remote_code} onclick={toggle_show_remote_code}>Show code</Button>
        </InputGroup>
    {:else if doc}
        <Popover block title={name} class="mw-70">
            {#snippet value()}
                                <div >
                    {@html Utils.render_markdown(doc)}
                </div>
                            {/snippet}
            <InputGroup>
                <InputGroupText class="w-100" style="font-weight: bold;">
                    {name}
                </InputGroupText>
            </InputGroup>
        </Popover>
    {/if}
    {#each the_options as option, item_index (item_index)}
        {#if option.type !== "bool"}
            <InputGroup>
                <InputGroupText>{option.name}</InputGroupText>
                <Input type={option.type}
                       placeholder={option.placeholder}
                       value={options.options[option.name]}
                       oninput={(event) => change_option(option.name, event.target.value)}/>
            </InputGroup>
        {:else}
            <Button block outline={!options.options[option.name]}
                    onclick={() => { options.options[option.name] = !options.options[option.name]; edit(); }}>{option.name}</Button>
        {/if}
    {/each}
    {#if !remote_name || show_remote_code}
        <div style="height: {options.height}px; overflow-y: auto" data-testid="Javascript-code">
            {#if remote_name}
                <AutoHideBadge color="warning">readonly</AutoHideBadge>
            {/if}
            <CodeMirror bind:value={options.code}
                        placeholder="One or more lines of Javascript code..."
                        lineWrapping={true}
                        readonly={remote_name}
                        onchange={edit}
            />
            <pre class="d-test">{options.code}</pre>
        </div>
    {/if}
</Operation>
