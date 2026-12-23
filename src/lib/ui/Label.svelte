<script lang="ts">
    import type {Snippet} from "svelte";

    let {class: className = '', children, ...rest}: {class?: string, children?: Snippet, [key: string]: unknown} = $props();
</script>

<label class={['form-label', className]} {...rest}>{@render children?.()}</label>
