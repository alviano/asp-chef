<script lang="ts">
    import type {Snippet} from "svelte";

    let {class: className = '', children, ...rest}: {class?: string, children?: Snippet, [key: string]: unknown} = $props();
</script>

<span class={['input-group-text', className]} {...rest}>{@render children?.()}</span>
