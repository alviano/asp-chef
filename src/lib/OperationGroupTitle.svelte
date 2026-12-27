<script lang="ts">
    // The title of a group of operations: a click opens the group, or closes it.
    import {type Section, toggle_group} from "$lib/operation_groups";
    import {Icon} from "$lib/ui";
    import {tick} from "svelte";

    let {section, ontoggle}: {section: Section, ontoggle?: (open: boolean) => void} = $props();

    let button: HTMLElement | undefined = $state();

    async function toggle() {
        const open = !section.open;
        toggle_group(section.id);
        await tick();
        button?.parentElement?.scrollIntoView({block: 'nearest'});
        ontoggle?.(open);
    }
</script>

<!-- the field to find an operation keeps the focus, if it has it -->
<button type="button" bind:this={button} class="operations-title operations-group" aria-expanded={section.open} data-group={section.id}
        onpointerdown={(event) => event.preventDefault()} onclick={toggle}>
    <Icon name={section.open ? 'chevron-down' : 'chevron-right'} />
    <span class="operations-group-name">{section.title}</span>
    <span class="operations-count" aria-hidden="true">{section.operations.length}</span>
</button>
