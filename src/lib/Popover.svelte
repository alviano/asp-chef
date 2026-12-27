<script lang="ts">
  // Help shown next to an element (when ui.show_help): rendered in <body> with fixed position, kept inside the window,
  // so that scrolling panels do not clip it.
  import type {Snippet} from "svelte";
  import newUniqueId from 'locally-unique-id-generator';
  import {ui} from "$lib/state.svelte";
  import {portal} from "$lib/ui";

  interface Props {
    // the element showing the popover: the children (wrapped in a span), or the element with this id
    id?: string | null;
    children?: Snippet;
    // content and title of the popover: a string, or a snippet
    value?: string | Snippet | null;
    title?: string | Snippet;
    placement?: 'left' | 'top' | 'bottom' | 'right' | 'auto';
    trigger?: 'click' | 'hover' | 'focus';
    isOpen?: boolean | null;
    block?: boolean | null;
    class?: string;
  }

  let {
    id = null,
    children,
    value = null,
    title = '',
    placement = 'top',
    trigger = 'hover',
    isOpen = null,
    block = null,
    class: className = undefined,
  }: Props = $props();

  const random_id = newUniqueId();
  let _id = $derived(id || random_id);

  let active = $state(false);
  let target: HTMLElement | null = $state(null);
  let box: HTMLElement | undefined = $state();
  let position = $state({top: -10000, left: -10000});
  const open = $derived(ui.show_help && (isOpen ?? active) && target !== null);

  const GAP = 8;
  const PAUSE = 250;

  function place() {
    if (!target || !box) {
      return;
    }
    const rect = target.getBoundingClientRect();
    const width = box.offsetWidth, height = box.offsetHeight;
    const fits = {
      top: rect.top - height - GAP >= 0,
      bottom: rect.bottom + height + GAP <= window.innerHeight,
      left: rect.left - width - GAP >= 0,
      right: rect.right + width + GAP <= window.innerWidth,
    };
    let side = placement === 'auto' ? (['top', 'bottom', 'right', 'left'].find(s => fits[s]) ?? 'top') : placement;
    const opposite = {top: 'bottom', bottom: 'top', left: 'right', right: 'left'};
    if (!fits[side] && fits[opposite[side]]) {
      side = opposite[side];
    }
    let top, left;
    if (side === 'top' || side === 'bottom') {
      top = side === 'top' ? rect.top - height - GAP : rect.bottom + GAP;
      left = rect.left + rect.width / 2 - width / 2;
    } else {
      top = rect.top + rect.height / 2 - height / 2;
      left = side === 'left' ? rect.left - width - GAP : rect.right + GAP;
    }
    position = {
      top: Math.max(GAP, Math.min(top, window.innerHeight - height - GAP)),
      left: Math.max(GAP, Math.min(left, window.innerWidth - width - GAP)),
    };
  }

  $effect(() => {
    if (open && box) {
      place();
    }
  });

  // an icon button has no text for screen readers: its name is the title of the popover
  $effect(() => {
    const element = id ? document.getElementById(id) : target;
    const name = typeof title === 'string' && title ? title : typeof value === 'string' ? value : '';
    const buttons = element?.matches('button, a') ? [element] : [...element?.querySelectorAll('button, a') ?? []];
    if (name && buttons.length === 1 && !buttons[0].textContent.trim()) {
      buttons[0].setAttribute('aria-label', name);
    }
  });

  // the target: listen to hover, focus or click
  $effect(() => {
    const element = id ? document.getElementById(id) : target;
    if (id) {
      target = element;
    }
    if (!element) {
      return;
    }
    // not at once: the pointer goes over many elements while it moves
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const show_soon = () => { timeout = setTimeout(show, PAUSE); };
    const show = () => active = true;
    const hide = () => { clearTimeout(timeout); active = false; };
    const toggle = () => active = !active;
    const events: [string, () => void][] = trigger === 'hover' ? [['mouseenter', show_soon], ['mouseleave', hide]]
        : trigger === 'focus' ? [['focusin', show], ['focusout', hide]]
        : [['click', toggle]];
    for (const [event, handler] of events) {
      element.addEventListener(event, handler);
    }
    return () => {
      clearTimeout(timeout);
      for (const [event, handler] of events) {
        element.removeEventListener(event, handler);
      }
    };
  });
</script>

{#snippet string_or_snippet(content: string | Snippet | null)}
  {#if typeof content === 'function'}
    {@render content()}
  {:else if content}
    {content}
  {/if}
{/snippet}

{#if id}
  {@render children?.()}
{:else}
  <span id={_id} bind:this={target} class={block ? 'd-block' : 'd-inline-block'}>
    {@render children?.()}
  </span>
{/if}
{#if open}
  <div {@attach portal} bind:this={box} role="tooltip" class={['popover help-popover', className]}
       style="top: {position.top}px; left: {position.left}px;">
    {#if title}
      <div class="help-popover-header">{@render string_or_snippet(title)}</div>
    {/if}
    <div class="help-popover-body">{@render string_or_snippet(value)}</div>
  </div>
{/if}

<style>
  :global(.help-popover) {
    position: fixed;
    z-index: 1070;
    max-width: 276px;
    font-size: 0.8125rem;
    line-height: 1.5;
    background-color: var(--color-base-100);
    border: 1px solid var(--color-base-300);
    border-radius: var(--radius-box);
    box-shadow: 0 0.5rem 1.5rem var(--color-shadow);
    pointer-events: none;
    overflow-wrap: break-word;
  }
  :global(.help-popover-header) {
    padding: 0.75rem 1rem 0;
    font-weight: 600;
  }
  :global(.help-popover-body) {
    padding: 0.5rem 1rem 0.75rem;
  }
  :global(.help-popover-body > :last-child, .help-popover-body > div > :last-child) {
    margin-bottom: 0;
  }
</style>
