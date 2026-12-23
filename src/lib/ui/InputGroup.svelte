<script lang="ts">
    import type {Snippet} from "svelte";

    interface Props {
        size?: 'sm' | 'lg' | string;
        class?: string;
        children?: Snippet;
        [key: string]: unknown;
    }

    let {size = undefined, class: className = '', children, ...rest}: Props = $props();
</script>

<div class={['input-group', size === 'sm' && 'input-group-sm', className]} {...rest}>{@render children?.()}</div>
