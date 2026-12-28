<script lang="ts">
    // The first line of an assistant: whether it can be used, and what to do about it.
    import type {Snippet} from "svelte";

    interface Props {
        state: 'on' | 'waiting' | 'error' | 'off';
        testid?: string;
        text: Snippet;
        children?: Snippet;     // on the right
    }

    let {state, testid, text, children}: Props = $props();
</script>

<div class="assistant-status">
    <span class={['assistant-dot', `assistant-dot-${state}`]}></span>
    <span class="assistant-status-text" data-testid={testid}>{@render text()}</span>
    {@render children?.()}
</div>
