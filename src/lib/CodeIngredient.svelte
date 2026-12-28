<script>
    // An ingredient with code of the user (Javascript, @preview/Python), and the options that the code declares
    import {Recipe} from "$lib/recipe";
    import {Utils} from "$lib/utils";
    import {Button, Input, InputGroup, InputGroupText} from "$lib/ui";
    import Operation from "$lib/Operation.svelte";
    import HeightGrip from "$lib/HeightGrip.svelte";
    import CodeMirror from "$lib/CodeMirror.svelte";
    import {declared_options, description_of, with_defaults} from "$lib/core/code_operation";
    import {onDestroy, onMount} from "svelte";
    import Popover from "$lib/Popover.svelte";
    import {AutoHideBadge} from "dumbo-svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding,
        operation,
        default_extra_options,
        language,
        describe = undefined,       // not for a registered operation: what the code answers to "DESCRIBE"
        extensions = undefined,
        testid,
        remote = undefined      // a registered operation: its code cannot be changed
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

    // the fields show the default values, that the code gets also if they are not in the recipe yet (see run_code)
    function set_options(declared) {
        the_options = declared;
        Object.assign(options.options, with_defaults(options.options, declared));
    }

    async function listener() {
        try {
            // the recipe waits for this: the same time limit as the execution
            const description = description_of(await describe(options.code));
            name = description.name;
            doc = description.doc;
            set_options(description.options);
        } catch (error) {
            console.log(`Error in ${language} DESCRIBE:`, index, error);
        }
        return the_options;
    }

    function toggle_show_remote_code() {
        show_remote_code = !show_remote_code;
    }

    onMount(() => {
        if (remote) {
            name = remote.name;
            doc = remote.doc;
            if (options) {
                options.code = remote.code;
                set_options(declared_options(remote.options));
                edit();
            }
        } else {
            Recipe.show_in_view(id, listener);
        }
    });

    onDestroy(() => {
        if (!remote) {
            Recipe.hide_view(id);
        }
    });
</script>

<Operation {id} {operation} {options} {index} {default_extra_options} {add_to_recipe} {keybinding}>
    {#snippet description()}
        <div >
            {#if remote}
                {@html Utils.render_markdown(doc)}
            {/if}
        </div>
    {/snippet}
    {#if remote}
        <InputGroup>
            <Button block outline={!show_remote_code} onclick={toggle_show_remote_code}>Show code</Button>
        </InputGroup>
    {:else if doc}
        <Popover block interactive title={name} class="mw-70">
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
    {#if !remote || show_remote_code}
        <div style="height: {options.height}px; overflow-y: auto" data-testid={testid}>
            {#if remote}
                <AutoHideBadge color="warning">readonly</AutoHideBadge>
            {/if}
            <CodeMirror bind:value={options.code}
                        placeholder={`One or more lines of ${language} code...`}
                        lineWrapping={true}
                        readonly={remote !== undefined}
                        {extensions}
                        onchange={edit}
            />
            <pre class="d-test">{options.code}</pre>
        </div>
        <HeightGrip bind:height={options.height} usual={default_extra_options.height.default} onedit={edit} />
    {/if}
</Operation>
