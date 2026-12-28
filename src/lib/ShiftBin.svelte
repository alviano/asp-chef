<script lang="ts">
    // A menu whose button is replaced by a bin while Shift is held. It is for what can be undone: there is no question.
    // The bar where it is has the class `shift-area`, and says if the pointer is there (see shift.svelte.ts).
    import type {Snippet} from "svelte";
    import {Button, Icon} from "$lib/ui";
    import {shift} from "$lib/shift.svelte";

    interface Props {
        title: string;
        label: string;
        testid: string;
        pointed: boolean;
        onclick: () => void;
        children: Snippet;
    }

    let {title, label, testid, pointed, onclick, children}: Props = $props();
</script>

<!-- the bin covers the button of the menu (still there for the keyboard: Shift+Tab goes back to it) -->
<span class={['end', pointed && shift.down && 'here', shift.everywhere && 'everywhere']}>
    <span class="bin">
        <Button size="sm" color="danger" tabindex="-1" {title} aria-label={label} data-testid={testid}
                onclick={(event: MouseEvent) => { if (event.shiftKey) { onclick(); } }}>
            <Icon name="trash" />
        </Button>
    </span>
    <span class="covered">{@render children()}</span>
</span>

<style>
    .end {
        position: relative;
        display: inline-flex;
        isolation: isolate;
    }

    .bin {
        position: absolute;
        inset: 0;
        z-index: 1;     /* the transparent button of the menu would take the clicks */
        visibility: hidden;
    }

    /* not where the menu has the focus of the keyboard */
    .everywhere, :global(.shift-area:hover) .here {
        &:not(:has(.covered :global(:focus-visible))) {
            .bin {
                visibility: visible;
            }

            .covered {
                opacity: 0;
            }
        }
    }
</style>
