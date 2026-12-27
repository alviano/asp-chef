<script>
    import {track} from "$lib/track";
    import {untrack} from "svelte";
    import { Utils } from "$lib/utils";
    import { AIAssistantUtils } from "./ai_assistant";
    import { render_message } from "./chat_view";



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
        height = 400
    } = $props();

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

<style>
    .chat-box::-webkit-scrollbar { width: 6px; }
    .chat-box::-webkit-scrollbar-track { background: transparent; }
    .chat-box::-webkit-scrollbar-thumb { background: #cbd5e0; border-radius: 10px; }

    .message-container {
        transition: transform 0.2s ease;
    }

    .message-bubble {
        border-radius: 12px;
        position: relative;
        transition: all 0.2s ease;
        max-width: 95%;
    }

    .user-bubble {
        background: #f8fbff;
        border-right: 4px solid #0d6efd !important;
        box-shadow: 0 2px 4px rgba(13, 110, 253, 0.05);
        margin-left: auto;
    }

    .assistant-bubble {
        background: #ffffff;
        border-left: 4px solid #198754 !important;
        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.05);
        margin-right: auto;
    }

    .message-actions {
        opacity: 0;
        transition: opacity 0.2s ease;
        background: rgba(255, 255, 255, 0.9);
        border-radius: 6px;
        padding: 2px 8px;
        box-shadow: 0 2px 5px rgba(0,0,0,0.1);
        z-index: 10;
    }

    .message-bubble:hover .message-actions {
        opacity: 1;
    }

    .thought-section {
        background: #fff9eb;
        border-radius: 6px;
        border: 1px dashed #ffeeba;
    }

    .markdown-body {
        font-size: 0.95rem;
        line-height: 1.6;
    }
</style>

<div bind:this={chat_box} class="chat-box mb-3 d-flex flex-column gap-3"
     style="height:{height}px; overflow-y:auto; background:#f1f5f9; border:1px solid #e2e8f0; padding:20px; border-radius:12px;"
     onscroll={handleScroll}>

    {#if messages.length === 0}
        <div class="h-100 d-flex flex-column align-items-center justify-content-center text-muted">
            <span class="opacity-50" style="font-size: 3rem;">🤖</span>
            <p class="small mt-2 fw-bold">Sous-Chef ready. Ask for assistance.</p>
        </div>
    {/if}

    {#each messages as msg, i (i)}
        <div class="message-container d-flex flex-column">
            {#if msg.content.startsWith('SYSTEM:') && msg.role === 'user'}
                <div class="alert alert-info border-0 shadow-sm p-3 mb-3" style="font-size: 0.85rem; background: #e0f2fe; color: #0369a1; border-radius: 12px;">
                    <div class="d-flex justify-content-between align-items-center mb-2">
                        <div class="fw-bold text-uppercase" style="font-size: 0.65rem; letter-spacing: 1px;">
                            ⚙️ ASP Chef
                        </div>
                        <div class="d-flex gap-2">
                            <button class="btn btn-sm btn-link p-0 text-decoration-none" onclick={() => AIAssistantUtils.copyToClipboard(msg.content)} title="Copy">📋</button>
                            <button class="btn btn-sm btn-link p-0 text-decoration-none" onclick={() => { msg.collapsed = !msg.collapsed; messages = [...messages]; }}>
                                {msg.collapsed ? '▶ Show Details' : '▼ Hide Details'}
                            </button>
                        </div>
                    </div>
                    {#if !msg.collapsed}
                        <div class="mt-2 pt-2 border-top border-info border-opacity-25 markdown-body">
                            {@html render_message(msg.content.replace(/^SYSTEM:\s*/, ''))}
                        </div>
                    {/if}
                </div>
            {:else}
                <div class="message-bubble p-3 border {msg.role === 'user' ? 'user-bubble' : 'assistant-bubble'}">
                    <div class="d-flex justify-content-between align-items-center mb-2">
                        <div class="fw-bold text-uppercase text-muted" style="font-size: 0.65rem; letter-spacing: 1px;">
                            {msg.role === 'user' ? '👨‍🍳 Executive Chef' : '🤖 Sous Chef'}
                        </div>
                        <div class="message-actions position-absolute top-0 end-0 m-2 d-flex gap-1 border">
                            <button class="btn btn-sm btn-link p-0 px-1 text-decoration-none" onclick={() => AIAssistantUtils.copyToClipboard(msg.content)} title="Copy">📋</button>
                            <button class="btn btn-sm btn-link p-0 px-1 text-decoration-none" onclick={() => onEditMessage(i)} title="Edit" disabled={isGenerating}>✏️</button>
                            <button class="btn btn-sm btn-link p-0 px-1 text-decoration-none text-danger" onclick={() => onDeleteMessage(i)} title="Delete" disabled={isGenerating}>🗑️</button>
                        </div>
                    </div>

                    {#if editingIndex === i}
                        <!-- svelte-ignore a11y_autofocus -->
                        <textarea bind:value={editingContent} rows={3} class="form-control mb-2 shadow-inner bg-white" autofocus></textarea>
                        <div class="d-flex gap-2 justify-content-end">
                            <button class="btn btn-sm btn-light border" onclick={onCancelEdit}>Cancel</button>
                            <button class="btn btn-sm btn-primary" onclick={onSaveEdit} disabled={isGenerating}>Save</button>
                        </div>
                    {:else}
                        {#each AIAssistantUtils.parseMessage(msg.content) as part, item_index (item_index)}
                            {#if part.type === 'thought'}
                                <div class="thought-section mb-2 p-2 ps-3">
                                    <button class="btn btn-sm btn-link text-decoration-none p-0 text-warning fw-bold d-flex align-items-center" style="font-size: 0.7rem" onclick={() => { msg.showThinking = !msg.showThinking; messages = [...messages]; }}>
                                        <span class="me-1">{msg.showThinking ? '▼' : '▶'}</span>
                                        MISE EN PLACE {part.isOpen ? '(THINKING...)' : ''}
                                    </button>
                                    {#if msg.showThinking || (isGenerating && i === messages.length - 1 && part.isOpen)}
                                        <div class="small text-muted mt-2 fst-italic border-top pt-2 opacity-75">{@html render_message(part.content)}</div>
                                    {/if}
                                </div>
                            {:else}
                                <div class="markdown-body text-dark">
                                    {@html render_message(part.content || (isGenerating && i === messages.length - 1 && msg.role === 'assistant' ? "..." : ""))}
                                </div>
                            {/if}
                        {/each}
                        {#if msg.error}
                            <div class="alert alert-warning small mb-0" role="alert">{msg.error}</div>
                        {:else if msg.note}
                            <div class="small text-muted mt-2">{msg.note}</div>
                        {/if}
                    {/if}
                </div>
            {/if}
        </div>
    {/each}
</div>