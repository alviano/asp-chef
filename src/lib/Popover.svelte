<script>
  import { Popover } from "@sveltestrap/sveltestrap";
  import newUniqueId from 'locally-unique-id-generator';
  import {show_help} from "$lib/stores";

  /*
   * Content is received with <slot> elements (deprecated in Svelte 5) because legacy components pass it as
   * slot="value" and slot="title" (see SVELTE5_MIGRATION.md); <slot> also renders snippets passed by runes components.
   * `value` and `title` are also string props: a snippet with the same name is told apart by its type.
   */
  let {
    id = null,
    value = null,
    placement = 'top',
    trigger = 'hover',
    title = '',
    isOpen = null,
    block = null,
    class: className = undefined,
  } = $props();

  const random_id = newUniqueId();
  let _id = $derived(id || random_id);
</script>

{#if id}
  <!-- svelte-ignore slot_element_deprecated -->
  <slot class={block ? 'd-block' : 'd-inline-block'} />
{:else}
  <span id={_id} class={block ? 'd-block' : 'd-inline-block'}>
    <!-- svelte-ignore slot_element_deprecated -->
    <slot />
  </span>
{/if}
{#if $show_help}
  <Popover target={_id} {placement} {trigger} {isOpen} class={className}>
    <span slot="title">
      {#if typeof title === 'string' && title}
        {title}
      {:else}
        <!-- svelte-ignore slot_element_deprecated -->
        <slot name="title" />
      {/if}
    </span>

    {#if typeof value === 'string' && value}
      {value}
    {:else}
      <!-- svelte-ignore slot_element_deprecated -->
      <slot name="value" />
    {/if}
  </Popover>
{/if}
