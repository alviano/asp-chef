<script lang="ts" module>
    import type {Snippet} from "svelte";

    export interface MenuEntry {
        label: string;
        icon?: string;
        /** The key of the keyboard shortcut (the same of the page, if any): it also works in the open menu. */
        key?: string;
        /** For an entry that turns something on and off. */
        checked?: boolean;
        /** A short text at the right, instead of the key. */
        note?: string;
        danger?: boolean;
        disabled?: boolean;
        testid?: string;
        href?: string;      // opened in a new tab
        onclick?: () => void;
        help?: string | Snippet;
    }

    /** A group of entries: a line separates it from the previous one. */
    export interface MenuGroup {
        title?: string;
        entries: MenuEntry[];
    }
</script>

<script lang="ts">
    // A button that opens a menu, on top of everything (so that scrolling panels do not clip it).
    // Arrows, Home and End move in the menu; Escape, a click outside and Tab close it.
    import {tick} from "svelte";
    import Popover from "$lib/Popover.svelte";
    import Button from "./Button.svelte";
    import Icon from "./Icon.svelte";
    import {portal} from "./portal";

    interface Props {
        label: string;              // name of the button, for screen readers and as a tooltip
        groups: MenuGroup[];
        color?: string;
        children: Snippet;          // the content of the button
        [key: string]: unknown;
    }

    let {label, groups, color = undefined, children, ...rest}: Props = $props();

    let open = $state(false);
    let anchor: HTMLElement | undefined = $state();
    let menu: HTMLElement | undefined = $state();
    let position = $state({top: 0, right: 0, max_height: 0});

    const GAP = 6;
    const key_names = {ArrowLeft: '←', ArrowRight: '→'};
    const trigger = () => anchor?.querySelector('button');
    const items = () => [...menu?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not(:disabled)') ?? []];

    async function toggle() {
        open = !open;
        if (open) {
            const rect = anchor.getBoundingClientRect();
            const top = rect.bottom + GAP;
            position = {top, right: Math.max(GAP, window.innerWidth - rect.right), max_height: window.innerHeight - top - GAP};
            await tick();
            const height = menu?.offsetHeight ?? 0, above = rect.top - 2 * GAP;
            if (menu && menu.scrollHeight > menu.clientHeight && above > position.max_height) {     // no room below
                const needed = Math.min(menu.scrollHeight + height - menu.clientHeight, above);
                position = {...position, top: rect.top - GAP - needed, max_height: needed};
            }
            items()[0]?.focus();
        }
    }

    function close(focus_trigger: boolean) {
        open = false;
        if (focus_trigger) {
            trigger()?.focus();
        }
    }

    function choose(entry: MenuEntry, with_keyboard: boolean) {
        close(with_keyboard);   // with the mouse nothing keeps the focus: the shortcuts of the page work at once
        entry.onclick?.();
    }

    function onkeydown(event: KeyboardEvent) {
        if (event.altKey || event.ctrlKey || event.metaKey) {
            return;
        }
        const all = items();
        const index = all.indexOf(document.activeElement as HTMLElement);
        const shortcut = groups.flatMap(group => group.entries).find(({key, disabled}) => !disabled && key?.toLowerCase() === event.key.toLowerCase());
        if (event.key === 'ArrowDown') {
            all[(index + 1) % all.length]?.focus();
        } else if (event.key === 'ArrowUp') {
            all[(index <= 0 ? all.length : index) - 1]?.focus();
        } else if (event.key === 'Home') {
            all[0]?.focus();
        } else if (event.key === 'End') {
            all[all.length - 1]?.focus();
        } else if (event.key === 'Escape') {
            close(true);
        } else if (event.key === 'Tab') {
            close(true);
            return;     // the browser goes on from the button
        } else if (shortcut) {
            choose(shortcut, true);
        } else {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
    }

    function onpointerdown(event: PointerEvent) {
        const target = event.target as Node;
        if (open && !menu?.contains(target) && !anchor?.contains(target)) {
            close(false);
        }
    }
</script>

<svelte:window onresize={() => { open = false; }} onpointerdowncapture={onpointerdown} />

{#snippet content(entry: MenuEntry)}
    <span class="menu-icon">
        {#if entry.checked !== undefined}
            {#if entry.checked}<Icon name="check-lg" />{/if}
        {:else if entry.icon}
            <Icon name={entry.icon} />
        {/if}
    </span>
    <span class="menu-label">{entry.label}</span>
    {#if entry.note}
        <span class="menu-key">{entry.note}</span>
    {:else if entry.key}
        <kbd class="menu-key">{key_names[entry.key] ?? entry.key}</kbd>
    {/if}
{/snippet}

<span bind:this={anchor} class="d-inline-block">
    <Button {color} onclick={toggle} aria-haspopup="menu" aria-expanded={open} aria-label={label} title={label} {...rest}>
        {@render children()}
    </Button>
</span>

{#if open}
    <div {@attach portal} bind:this={menu} class="app-menu" role="menu" aria-label={label} tabindex="-1" {onkeydown}
         style="top: {position.top}px; right: {position.right}px; max-height: {position.max_height}px;">
        {#each groups as group, index (index)}
            <div role="group" aria-label={group.title} class="menu-group">
                {#if group.title}<div class="menu-title" aria-hidden="true">{group.title}</div>{/if}
                {#each group.entries as entry (entry.label)}
                    <Popover block placement="left" title={entry.help ? entry.label : ''} value={entry.help}>
                        {#if entry.href}
                            <a class="menu-entry" role="menuitem" tabindex="-1" href={entry.href} target="_blank"
                               onclick={() => close(false)}>{@render content(entry)}</a>
                        {:else}
                            <button type="button" class={['menu-entry', entry.danger && 'menu-danger']} tabindex="-1"
                                    role={entry.checked === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={entry.checked}
                                    disabled={entry.disabled} data-testid={entry.testid}
                                    onclick={(event) => choose(entry, event.detail === 0)}>{@render content(entry)}</button>
                        {/if}
                    </Popover>
                {/each}
            </div>
        {/each}
    </div>
{/if}

<style>
    .app-menu {
        position: fixed;
        z-index: 1055;
        width: 17.5rem;
        max-width: calc(100vw - 12px);
        padding: 0.375rem;
        overflow-y: auto;
        background-color: var(--color-base-100);
        border: 1px solid var(--color-base-300);
        border-radius: var(--radius-box);
        box-shadow: 0 0.5rem 1.5rem var(--color-shadow);
    }

    .app-menu:focus {
        outline: none;
    }

    .menu-group + .menu-group {
        margin-top: 0.375rem;
        padding-top: 0.375rem;
        border-top: 1px solid var(--color-base-300);
    }

    .menu-title {
        padding: 0.25rem 0.625rem;
        font-size: 0.75rem;
        color: var(--color-secondary);
    }

    .menu-entry {
        display: flex;
        align-items: center;
        gap: 0.625rem;
        width: 100%;
        min-height: 2rem;
        padding: 0.25rem 0.625rem;
        border-radius: var(--radius-field);
        font-size: 0.875rem;
        line-height: 1.25rem;
        text-align: left;
        text-decoration: none;
        color: var(--color-base-content);
        cursor: pointer;
    }

    .menu-entry:hover, .menu-entry:focus-visible {
        background-color: var(--color-hover);
    }

    .menu-entry:focus-visible {
        outline: 2px solid var(--color-primary);
        outline-offset: -2px;
    }

    .menu-entry:disabled {
        opacity: 0.45;
        cursor: default;
        background: none;
    }

    .menu-danger {
        color: var(--color-error);
    }

    .menu-danger:hover {
        background-color: var(--color-error-soft);
    }

    .menu-icon {
        flex: 0 0 1rem;
        line-height: 1;
    }

    .menu-label {
        flex: 1;
    }

    .menu-key {
        padding: 0;
        font-family: inherit;
        font-size: 0.75rem;
        color: var(--color-secondary);
        background: none;
        border: 0;
        box-shadow: none;
    }

    /* only fingers: probably there is no keyboard */
    @media not all and (any-pointer: fine) {
        kbd.menu-key {
            display: none;
        }
    }
</style>
