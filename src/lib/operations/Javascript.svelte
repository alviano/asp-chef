<script module>
    import {Option, Recipe} from "$lib/recipe";
    import {Utils} from "$lib/utils";

    const operation = "Javascript";
    export const default_extra_options = {
        height: Option(500, "Height of the editor", "number"),
        code: Option('', "Javascript code to execute", "string"),
        options: {},
    };

    const TYPES = `
bool
color
date
datetime-local
email
month
number
password
range
search
tel
text
time
url
week
    `.trim().split('\n');

    const listeners = new Map();

    Recipe.register_operation_type(operation, async (input, options, index, id) => {
        if (!options.code) {
            return input;
        }

        try {
            await listeners.get(id)();
        } catch (error) { /* component not mounted, possibly because of headless mode */ }

        try {
            return await Utils.worker_run(options.code, input, options.options);
        } catch (error) {
            const res = [...input];
            Recipe.set_errors_at_index(index, error, res);
            return res;
        }
    });
</script>

<script>
    import {Button, Input, InputGroup, InputGroupText} from "@sveltestrap/sveltestrap";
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

    function set_options(describe) {
        the_options = describe.map(option => {
            const [name, type, placeholder, value] = Utils.split_with_limit(option, '|', 4);
            if (!(name in options.options)) {
                options.options[name] = value;
            }
            return {
                name,
                type: TYPES.includes(type) ? type : "text",
                placeholder,
                default: type !== "bool" ? value : !!value
            };
        });
    }

    async function listener() {
        try {
            let describe = await Utils.worker_run(options.code, [], "DESCRIBE");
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
            listeners.set(id, listener);
        }
    });

    onDestroy(() => {
        if (remote_name === undefined) {
            listeners.set(id, null);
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
    {#each the_options as option}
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
                        placeholder={`One or more lines of Javascript code...`}
                        lineWrapping={true}
                        readonly={remote_name}
                        onchange={edit}
            />
            <pre class="d-test">{options.code}</pre>
        </div>
    {/if}
</Operation>
