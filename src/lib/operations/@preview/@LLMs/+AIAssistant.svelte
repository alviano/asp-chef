<script>
    import {track} from "$lib/track";
    import {untrack} from "svelte";
    import { Utils } from "$lib/utils";
    import { AIAssistantUtils } from "./ai_assistant";
    import { render_message } from "./chat_view";
    import { split_suggestions } from "./suggested_ingredients";
    import SuggestedIngredients from "./+SuggestedIngredients.svelte";
    import { Button, Icon } from "$lib/ui";
    import HeightGrip from "$lib/HeightGrip.svelte";

    /**
     * @typedef {Object} Props
     * @property {any} [messages]
     * @property {boolean} [isGenerating]
     * @property {any} [editingIndex]
     * @property {string} [editingContent]
     * @property {any} chatContainer
     * @property {boolean} [isUserScrolling]
     * @property {any} onEditMessage
     * @property {any} onDeleteMessage
     * @property {any} onCancelEdit
     * @property {any} onSaveEdit
     * @property {number} [height]
     * @property {number} usualHeight
     * @property {() => void} onHeight - the user chose the height
     * @property {string} userInput
     * @property {string} placeholder
     * @property {boolean} [disabled] - nothing can be asked now
     * @property {boolean} [working] - it is reading the documentation
     * @property {string} assistant - the id of the ingredient
     * @property {(question: string) => void} onAsk - a question written by ASP Chef for the user
     * @property {() => void} onSend
     * @property {() => void} onStop
     * @property {() => void} onClear
     * @property {import('svelte').Snippet} [empty] - shown when there are no messages
     * @property {import('svelte').Snippet} [notice] - above the question
     */

    /** @type {Props} */
    let {
        messages = $bindable([]),
        isGenerating = false,
        editingIndex = $bindable(-1),
        editingContent = $bindable(""),
        chatContainer = $bindable(),
        isUserScrolling = $bindable(false),
        onEditMessage,
        onDeleteMessage,
        onCancelEdit,
        onSaveEdit,
        height = $bindable(400),
        usualHeight,
        onHeight,
        userInput = $bindable(""),
        placeholder,
        disabled = false,
        working = false,
        assistant,
        onAsk,
        onSend,
        onStop,
        onClear,
        empty,
        notice
    } = $props();

    const can_send = $derived(!disabled && !isGenerating && userInput.trim() !== "");

    let chat_box = $state.raw();

    $effect.pre(() => {
        track(chat_box);  // dependencies of the legacy `$:` statement
        untrack(() => {
            chatContainer = chat_box;
        });
    });

    $effect.pre(() => {
        track(chat_box, messages);  // dependencies of the legacy `$:` statement
        untrack(() => {
            if (chat_box && messages) {
                setTimeout(() => {
                    for (const pre of chat_box?.querySelectorAll('pre:not([data-copy])') ?? []) {
                        pre.dataset.copy = 'yes';       // the messages change often, and most of the code is the same
                        Utils.add_copy_button(pre);
                    }
                }, 0);
            }
        });
    });

    function handleScroll() {
        if (chatContainer) {
            isUserScrolling = (chatContainer.scrollHeight - chatContainer.scrollTop - chatContainer.clientHeight) > 30;
        }
    }
</script>

{#snippet action(icon, name, onclick, isDisabled = false)}
    <button type="button" class="chat-action" {onclick} title={name} aria-label={name} disabled={isDisabled}><Icon name={icon} aria-hidden="true" /></button>
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<!-- the keyboard has to reach it, to scroll it -->
<div bind:this={chat_box} class="chat-box" role="region" aria-label="Chat" tabindex="0" style="height: {height}px" onscroll={handleScroll}>
    {#if messages.length === 0}
        <div class="chat-empty">
            {#if empty}{@render empty()}{:else}Ask about ASP Chef, or about the ingredients above this one.{/if}
        </div>
    {/if}

    {#each messages as msg, i (i)}
        {#if msg.content.startsWith('SYSTEM:') && msg.role === 'user'}
            <div class="chat-note">
                <div class="chat-title">
                    <button type="button" class="chat-toggle" aria-expanded={!msg.collapsed}
                            onclick={() => { msg.collapsed = !msg.collapsed; messages = [...messages]; }}>
                        <Icon name={msg.collapsed ? 'chevron-right' : 'chevron-down'} aria-hidden="true" /> Given by ASP Chef
                    </button>
                    <span class="chat-actions">{@render action('copy', 'Copy', () => AIAssistantUtils.copyToClipboard(msg.content))}</span>
                </div>
                {#if !msg.collapsed}
                    <div class="chat-content">{@html render_message(msg.content.replace(/^SYSTEM:\s*/, ''))}</div>
                {/if}
            </div>
        {:else if msg.draft && msg.collapsed}
            <div class="chat-note">
                <div class="chat-title">
                    <button type="button" class="chat-toggle" aria-expanded="false" onclick={() => { msg.collapsed = false; messages = [...messages]; }}>
                        <Icon name="chevron-right" aria-hidden="true" /> First draft
                    </button>
                </div>
            </div>
        {:else}
            <div class={['chat-message', msg.role === 'user' && 'chat-question']}>
                <div class="chat-title">
                    <span>{msg.role === 'user' ? 'You' : 'Sous-chef'}</span>
                    <span class="chat-actions">
                        {@render action('copy', 'Copy', () => AIAssistantUtils.copyToClipboard(msg.content))}
                        {@render action('pencil', 'Edit', () => onEditMessage(i), isGenerating)}
                        {@render action('trash', 'Delete', () => onDeleteMessage(i), isGenerating)}
                    </span>
                </div>

                {#if editingIndex === i}
                    <!-- svelte-ignore a11y_autofocus -->
                    <textarea bind:value={editingContent} rows={3} class="textarea w-100" aria-label="Message" autofocus></textarea>
                    <div class="d-flex gap-2 justify-content-end mt-2">
                        <Button size="sm" onclick={onCancelEdit}>Cancel</Button>
                        <Button size="sm" color="primary" onclick={onSaveEdit} disabled={isGenerating}>Save</Button>
                    </div>
                {:else}
                    {#each AIAssistantUtils.parseMessage(msg.content) as part, item_index (item_index)}
                        {#if part.type === 'thought'}
                            {const shown = $derived(msg.showThinking || (isGenerating && i === messages.length - 1 && part.isOpen))}
                            <div class="chat-thoughts">
                                <button type="button" class="chat-toggle" aria-expanded={!!shown}
                                        onclick={() => { msg.showThinking = !msg.showThinking; messages = [...messages]; }}>
                                    <Icon name={shown ? 'chevron-down' : 'chevron-right'} aria-hidden="true" /> {part.isOpen ? 'Thinking...' : 'Thoughts'}
                                </button>
                                {#if shown}
                                    <div class="chat-content">{@html render_message(part.content)}</div>
                                {/if}
                            </div>
                        {:else if msg.role === 'assistant'}
                            {const pieces = $derived(split_suggestions(part.content))}
                            {#each pieces as piece, piece_index (piece_index)}
                                {#if piece.type === 'recipe' && msg.seen}
                                    {const key = $derived(`${item_index}.${piece_index}`)}
                                    <SuggestedIngredients code={piece.content} {assistant} seen={msg.seen} accepted={msg.accepted?.[key]}
                                                          disabled={isGenerating} onask={onAsk}
                                                          main={piece_index === pieces.findLastIndex(({type}) => type === 'recipe')}
                                                          onaccept={accepted => { msg.accepted = {...msg.accepted, [key]: accepted}; messages = [...messages]; }} />
                                {:else}
                                    <div class="chat-content">{@html render_message(piece.content || (isGenerating && i === messages.length - 1 ? "..." : ""))}</div>
                                {/if}
                            {/each}
                        {:else}
                            <div class="chat-content">{@html render_message(part.content)}</div>
                        {/if}
                    {/each}
                    {#if msg.error}
                        <div class="alert alert-warning small mb-0" role="alert">{msg.error}</div>
                    {:else if msg.note}
                        <div class="chat-title">{msg.note}</div>
                    {/if}
                {/if}
            </div>
        {/if}
    {/each}
</div>
<HeightGrip bind:height usual={usualHeight} min={120} onedit={onHeight} />

{#if working}
    <div class="chat-working" role="status"><span class="spinner-border spinner-border-sm"></span> Reading the documentation...</div>
{/if}
{@render notice?.()}

<div class="chat-composer">
    <textarea bind:value={userInput} {placeholder} class="textarea" rows={2} aria-label={placeholder} disabled={disabled || isGenerating}
              onkeydown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
                      event.preventDefault();
                      if (can_send) onSend();
                  }
              }}></textarea>
    <div class="chat-buttons">
        {#if isGenerating}
            <Button color="danger" outline size="sm" onclick={onStop}><Icon name="stop-fill" aria-hidden="true" /> Stop</Button>
        {:else}
            <Button color="primary" size="sm" onclick={onSend} disabled={!can_send}><Icon name="send" aria-hidden="true" /> Send</Button>
        {/if}
        <Button size="sm" onclick={onClear} disabled={messages.length === 0 && !isGenerating}>Clear</Button>
    </div>
</div>
