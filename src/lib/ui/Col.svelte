<script lang="ts">
    import type {Snippet} from "svelte";

    interface Props {
        xs?: number | string;
        md?: number | string;
        class?: string;
        children?: Snippet;
        [key: string]: unknown;
    }

    let {xs = undefined, md = undefined, class: className = '', children, ...rest}: Props = $props();
</script>

<div class={[xs ? `col-${xs}` : (md ? '' : 'col'), md && `col-md-${md}`, className]} {...rest}>{@render children?.()}</div>
