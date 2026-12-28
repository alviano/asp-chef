<script lang="ts">
    import type {Snippet} from "svelte";
    import type {ClassValue} from "svelte/elements";

    let {class: className = '', children, ...rest}: {class?: ClassValue, children?: Snippet, [key: string]: unknown} = $props();
</script>

<div class={['card', className]} {...rest}>{@render children?.()}</div>
