<script lang="ts">
  import type {Snippet} from "svelte";
  import { Popover } from "@sveltestrap/sveltestrap";
  import newUniqueId from 'locally-unique-id-generator';
  import {ui} from "$lib/state.svelte";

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
  <span id={_id} class={block ? 'd-block' : 'd-inline-block'}>
    {@render children?.()}
  </span>
{/if}
{#if ui.show_help}
  <Popover target={_id} {placement} {trigger} {isOpen} class={className}>
    <span slot="title">{@render string_or_snippet(title)}</span>
    {@render string_or_snippet(value)}
  </Popover>
{/if}
