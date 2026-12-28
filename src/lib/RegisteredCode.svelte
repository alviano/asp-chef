<script>
    // An operation registered with @config/Register Javascript or @config/Register Python: its ingredient, or the button to add it
    import {Recipe} from "$lib/recipe";
    import CodeIngredient from "$lib/CodeIngredient.svelte";
    import {default_extra_options} from "$lib/operations/Javascript.logic";     // the same for Python
    import {onMount} from "svelte";

    let {
        id,
        options = $bindable(),
        index,
        add_to_recipe,
        keybinding,
        remote_name
    } = $props();

    const remote = $derived(Recipe.get_remote_code_operation(remote_name));
    let extensions = $state.raw(undefined);

    onMount(async () => {
        if (id !== undefined) {     // colors of the code
            extensions = remote.language === "Python" ? (await import("$lib/python_language")).python_extensions :
                [(await import("@codemirror/lang-javascript")).javascript()];
        }
    });
</script>

<CodeIngredient {id} operation={remote_name} bind:options {index} {default_extra_options} {add_to_recipe} {keybinding}
                language={remote.language} testid={`${remote.language}-code`} {extensions} {remote} />
