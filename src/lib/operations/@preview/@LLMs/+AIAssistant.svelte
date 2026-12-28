<script>
    import {track} from "$lib/track";
    import {tick, untrack} from "svelte";
    import { Utils } from "$lib/utils";
    import { AIAssistantUtils } from "./ai_assistant";
    import { keep_place } from "./keep_place";
    import { last_thought, render_message, rows_of } from "./chat_view";
    import { recipe } from "$lib/stores";
    import { undo_is_for_recipe } from "$lib/history.svelte";
    import { ui } from "$lib/state.svelte";
    import { is_phone } from "$lib/phone.svelte";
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
     * @property {boolean} [working] - ASP Chef is answering a request of the model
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

    const rows = $derived(rows_of(messages));

    // some questions to start from: they are only written, the user sends them
    const above = $derived($recipe.slice(0, Math.max($recipe.findIndex(({id}) => id === assistant), 0)));
    const examples = $derived([
        ...(above.some((_, index) => ui.errors_at_index[index]) ? ['What is wrong in this recipe?'] : []),
        ...(above.length > 0 ? ['Explain this recipe', 'Show the result as a graph'] : ['What can I do with ASP Chef?', 'Which operations draw a chart?']),
    ]);
    let question = $state.raw();
    async function write(text) {
        userInput = text;
        await tick();
        question?.focus();
    }
    /** Do it, and go on writing: the button that was used can go away, with the focus. On phones the keyboard would open. */
    function and_write(action) {
        action();
        if (!is_phone()) {
            question?.focus({preventScroll: true});
        }
    }

    // The chat grows up to its height, and it follows the answer until the user does something in it:
    // also after the end, since the suggestions are shown a bit later.
    let following = false;
    let list = $state.raw();
    let composer = $state.raw();
    let is_full = $state.raw(false);      // then its height can be chosen

    $effect(() => {
        if (isGenerating) {
            following = true;
            isUserScrolling = false;
        }
    });

    $effect(() => {
        if (!list || !chat_box) return;
        let bottom = chat_box.offsetHeight;
        let frame;
        const observer = new ResizeObserver(() => {
            // before the page is painted: nothing moves under the pointer
            if (following && !isUserScrolling) {
                chat_box.scrollTop = chat_box.scrollHeight;
            }
            const grown = chat_box.offsetHeight - bottom;
            bottom = chat_box.offsetHeight;
            const end = composer?.getBoundingClientRect().bottom;
            if (following && grown > 0 && end > innerHeight && end - grown <= innerHeight) {
                composer.scrollIntoView({block: 'nearest'});        // the chat has just pushed it out of the page
            }
            // later: the handle that is added would be a loop for the observer, that is, an error
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => { is_full ||= chat_box.scrollHeight > chat_box.clientHeight + 1; });
        });
        observer.observe(list);
        return () => {
            observer.disconnect();
            cancelAnimationFrame(frame);
        };
    });

    $effect(() => {
        if (messages.length === 0) is_full = false;
    });

    // only if it goes up: the event of a scroll to the end can come when there is already more text below
    let last_top = 0;
    function handleScroll() {
        if (chatContainer) {
            const {scrollTop, scrollHeight, clientHeight} = chatContainer;
            if (scrollHeight - scrollTop - clientHeight <= 30) {
                isUserScrolling = false;
            } else if (scrollTop < last_top) {
                isUserScrolling = true;
            }
            last_top = scrollTop;
        }
    }
</script>

{#snippet action(icon, name, onclick, isDisabled = false)}
    <button type="button" class="chat-action" {onclick} title={name} aria-label={name} disabled={isDisabled}><Icon name={icon} aria-hidden="true" /></button>
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<!-- the keyboard has to reach it, to scroll it -->
<div bind:this={chat_box} class="chat-box" role="region" aria-label="Chat" tabindex="0" style:max-height="{height}px" onscroll={handleScroll}
     onpointerdown={() => { following = isGenerating; }} onkeydown={() => { following = isGenerating; }}>
<div bind:this={list} class="chat-list">
    {#if messages.length === 0}
        <div class="chat-empty">
            {#if empty}{@render empty()}{:else}Ask about ASP Chef, or about the ingredients above this one.{/if}
            {#if !disabled}
                <div class="chat-examples">
                    {#each examples as text (text)}
                        <button type="button" class="chat-example" onclick={() => write(text)}>{text}</button>
                    {/each}
                </div>
            {/if}
        </div>
    {/if}

    {#each rows as row (row.index)}
        {const i = $derived(row.index)}
        {const msg = $derived(messages[i])}
        {#if row.type === 'steps'}
            <div class="chat-steps">
                <button type="button" class="chat-toggle" aria-expanded={!!msg.opened} title={row.label}
                        onclick={() => { msg.opened = !msg.opened; messages = [...messages]; }}>
                    <Icon name={msg.opened ? 'chevron-down' : 'chevron-right'} aria-hidden="true" /> <span>{row.label}</span>
                </button>
                {#if msg.opened}
                    {#each row.indexes as index (index)}
                        {const note = $derived(messages[index])}
                        {#if note}
                            <div class="chat-note">
                                <div class="chat-title">
                                    <button type="button" class="chat-toggle" aria-expanded={!note.collapsed}
                                            onclick={() => { note.collapsed = !note.collapsed; messages = [...messages]; }}>
                                        <Icon name={note.collapsed ? 'chevron-right' : 'chevron-down'} aria-hidden="true" /> <span>{note.step ?? 'Given by ASP Chef'}</span>
                                    </button>
                                    <span class="chat-actions">{@render action('copy', 'Copy', () => AIAssistantUtils.copyToClipboard(note.content))}</span>
                                </div>
                                {#if !note.collapsed}
                                    <div class="chat-content">{@html render_message(note.content.replace(/^SYSTEM:\s*/, ''))}</div>
                                {/if}
                            </div>
                        {/if}
                    {/each}
                {/if}
            </div>
        {:else if msg}
            <div class={['chat-message', msg.role === 'user' && 'chat-question']}>
                <div class="chat-title">
                    <span class={{'sr-only': msg.role === 'user'}}>{msg.role === 'user' ? 'You' : 'Sous-chef'}</span>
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
                            {const shown = $derived(msg.showThinking)}
                            <div class="chat-thoughts">
                                <button type="button" class="chat-toggle" aria-expanded={!!shown}
                                        onclick={() => { msg.showThinking = !msg.showThinking; messages = [...messages]; }}>
                                    <Icon name={shown ? 'chevron-down' : 'chevron-right'} aria-hidden="true" />
                                    <span>{part.isOpen && isGenerating && i === messages.length - 1 ? `Thinking... ${shown ? '' : last_thought(part.content)}` : 'Thoughts'}</span>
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
                                                          disabled={isGenerating} onask={text => and_write(() => onAsk(text))}
                                                          main={piece_index === pieces.findLastIndex(({type}) => type === 'recipe')}
                                                          onaccepting={() => and_write(() => keep_place(composer))}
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

    {#if working}
        <div class="chat-working" role="status"><span class="spinner-border spinner-border-sm"></span> Getting what the model asked for...</div>
    {/if}
</div>
</div>
{#if is_full}
    <HeightGrip bind:height usual={usualHeight} min={120} onedit={onHeight} />
{/if}

{@render notice?.()}

<div bind:this={composer} class={['chat-composer', disabled && 'chat-composer-disabled']}>
    <textarea bind:this={question} bind:value={userInput} {placeholder} rows={1} aria-label={placeholder} disabled={disabled} data-first-field data-undo-recipe
              onkeydown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
                      event.preventDefault();
                      if (can_send) onSend();
                  } else if (undo_is_for_recipe() && (event.ctrlKey || event.metaKey) && /^[zy]$/i.test(event.key)) {
                      keep_place(composer);
                  }
              }}></textarea>
    {#if messages.length > 0 || isGenerating}
        <Button size="sm" onclick={() => and_write(onClear)} title="Clear the chat" aria-label="Clear"><Icon name="trash" aria-hidden="true" /></Button>
    {/if}
    {#if isGenerating}
        <Button color="danger" outline size="sm" onclick={() => and_write(onStop)}><Icon name="stop-fill" aria-hidden="true" /> Stop</Button>
    {:else}
        <Button color="primary" size="sm" onclick={() => and_write(onSend)} disabled={!can_send}><Icon name="send" aria-hidden="true" /> Send</Button>
    {/if}
</div>
