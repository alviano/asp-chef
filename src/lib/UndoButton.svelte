<script lang="ts">
    // Undo, or redo: a click for the last change; a long press, the right button or the down arrow for a list, to choose how many.
    import {tick} from "svelte";
    import {finish_writing, recipe_history} from "$lib/history.svelte";
    import {Recipe} from "$lib/recipe";
    import {REDO, UNDO} from "$lib/shortcut";
    import {Button, Icon, portal} from "$lib/ui";

    let {redo = false}: {redo?: boolean} = $props();

    const LONG = 400;   // ms
    const GAP = 6;
    const name = $derived(redo ? 'Redo' : 'Undo');
    const steps = $derived((redo ? recipe_history.redo : recipe_history.undo).toReversed());    // the first is the next one
    const writing = $derived(!redo && recipe_history.writing);
    const enabled = $derived(steps.length > 0 || writing);
    // what is being written comes first
    const title = $derived(!enabled ? `Nothing to ${name.toLowerCase()}` :
        `${name}: ${writing ? 'what you are writing' : steps[0].label} (${redo ? REDO : UNDO})` +
        (steps.length + (writing ? 1 : 0) > 1 ? '\nHold it to choose more changes' : ''));

    let open = $state(false);
    let marked = $state(0);     // the entries up to this one
    let anchor: HTMLElement | undefined = $state();
    let list: HTMLElement | undefined = $state();
    let position = $state({top: 0, right: 0, max_height: 0});
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let held = false;           // the click at the end of a long press is not another command

    const items = () => [...list?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []];

    async function show() {
        clearTimeout(timeout);
        if (!redo) {
            finish_writing();
        }
        if (open || steps.length === 0) {
            return;
        }
        const rect = anchor.getBoundingClientRect(), top = rect.bottom + GAP;
        position = {top, right: Math.max(GAP, window.innerWidth - rect.right), max_height: Math.min(360, window.innerHeight - top - GAP)};
        marked = 0;
        open = true;
        await tick();
        items()[0]?.focus();
    }

    function press(event: PointerEvent) {
        held = false;
        clearTimeout(timeout);
        if (event.button === 0) {
            timeout = setTimeout(() => {
                held = true;
                void show();
            }, LONG);
        }
    }

    function click() {
        clearTimeout(timeout);
        if (held) {
            held = false;
        } else if (open) {
            open = false;
        } else if (enabled) {
            Recipe.undo(redo);
        }
    }

    function close() {
        open = false;
        anchor?.querySelector('button')?.focus();
    }

    function choose(how_many: number, with_keyboard: boolean) {
        open = false;
        if (with_keyboard) {
            close();
        }
        Recipe.undo(redo, how_many);
    }

    function onkeydown(event: KeyboardEvent) {
        const all = items(), last = all.length - 1;
        const next = {ArrowDown: Math.min(marked + 1, last), ArrowUp: Math.max(marked - 1, 0), Home: 0, End: last}[event.key];
        if (event.altKey || event.ctrlKey || event.metaKey) {
            return;
        } else if (next !== undefined) {
            all[next]?.focus();
        } else if (event.key === 'Escape') {
            close();
        } else if (event.key === 'Tab') {
            close();
            return;     // the browser goes on from the button
        } else {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
    }

    function outside(event: PointerEvent) {
        const target = event.target as Node;
        if (open && !list?.contains(target) && !anchor?.contains(target)) {
            open = false;
        }
    }

    // the list is of the changes that there were
    $effect(() => {
        if (steps.length === 0) {
            open = false;
        }
    });
    $effect(() => () => clearTimeout(timeout));
</script>

<svelte:window onresize={() => { open = false; }} onpointerdowncapture={outside} />

<!-- not disabled: it would lose the focus after the last step -->
<span bind:this={anchor} class="undo-button">
    <Button aria-label={name} aria-disabled={!enabled} aria-haspopup="menu" aria-expanded={open} {title} data-testid="TopBar-{name.toLowerCase()}"
            onclick={click} onpointerdown={press} onpointerleave={() => clearTimeout(timeout)} onpointercancel={() => clearTimeout(timeout)}
            oncontextmenu={(event) => { event.preventDefault(); void show(); }}
            onkeydown={(event) => { if (event.key === 'ArrowDown') { event.preventDefault(); void show(); } }}>
        <Icon name={redo ? 'arrow-clockwise' : 'arrow-counterclockwise'} />
    </Button>
</span>

{#if open}
    <div {@attach portal} bind:this={list} class="undo-list" role="menu" aria-label="Changes to {name.toLowerCase()}" tabindex="-1" {onkeydown}
         style="top: {position.top}px; right: {position.right}px; max-height: {position.max_height}px;" data-testid="UndoList">
        <div class="undo-title" aria-live="polite">{name} {marked === 0 ? 'the last change' : `${marked + 1} changes`}</div>
        <div class="undo-entries">
            {#each steps as step, index (index)}
                <button type="button" role="menuitem" tabindex="-1" class={{marked: index <= marked}} title={step.label}
                        onpointerenter={() => { marked = index; }} onfocus={() => { marked = index; }}
                        onclick={(event) => choose(index + 1, event.detail === 0)}>{step.label[0].toUpperCase()}{step.label.slice(1)}</button>
            {/each}
        </div>
    </div>
{/if}

<style>
    .undo-button {
        display: inline-block;
        -webkit-touch-callout: none;
        user-select: none;
    }

    .undo-button > :global([aria-disabled='true']) {
        opacity: 0.35;
        cursor: default;
    }

    .undo-list {
        position: fixed;
        z-index: 1055;
        display: flex;
        flex-direction: column;
        width: 17.5rem;
        max-width: calc(100vw - 12px);
        padding: 0.375rem;
        font-size: 0.875rem;
        line-height: 1.25rem;
        color: var(--color-base-content);
        background-color: var(--color-base-100);
        border: 1px solid var(--color-base-300);
        border-radius: var(--radius-box);
        box-shadow: 0 0.5rem 1.5rem var(--color-shadow);
    }

    .undo-title {
        flex: none;
        padding: 0.25rem 0.625rem;
        font-size: 0.75rem;
        color: var(--color-secondary);
    }

    .undo-entries {
        overflow-y: auto;
    }

    .undo-entries button {
        display: block;
        width: 100%;
        min-height: 2rem;
        padding: 0.25rem 0.625rem;
        overflow: hidden;
        text-align: left;
        text-overflow: ellipsis;
        white-space: nowrap;
        cursor: pointer;
    }

    .undo-entries button.marked {
        background-color: var(--color-hover);
    }

    .undo-entries button:focus-visible {
        outline: 2px solid var(--color-primary);
        outline-offset: -2px;
    }
</style>
