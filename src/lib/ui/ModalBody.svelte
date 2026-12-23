<script lang="ts">
    import type {Snippet} from "svelte";

    let {class: className = '', children, ...rest}: {class?: string, children?: Snippet, [key: string]: unknown} = $props();
</script>

<div class={['modal-body py-2', className]} {...rest}>{@render children?.()}</div>
