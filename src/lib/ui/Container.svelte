<script lang="ts">
    import type {Snippet} from "svelte";

    let {fluid = false, class: className = '', children, ...rest}:
        {fluid?: boolean, class?: string, children?: Snippet, [key: string]: unknown} = $props();
</script>

<div class={[fluid ? 'container-fluid' : 'container mx-auto', className]} {...rest}>{@render children?.()}</div>
