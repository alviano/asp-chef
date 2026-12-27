import { Utils } from "$lib/utils";
import { Recipe } from "$lib/recipe";
import { compact_options, shorten, similar_operations } from "./local_assistant_prompt";
import { LOCAL_SYSTEM_PROMPT, REMOTE_SYSTEM_PROMPT, common_extra_options } from "./ai_assistant_options";

export const AIAssistantUtils = {
    localSystemPrompt: LOCAL_SYSTEM_PROMPT,

    remoteSystemPrompt: REMOTE_SYSTEM_PROMPT,

    parseMessage(content: string) {
        const parts = [];
        let remaining = content;

        while (remaining.length > 0) {
            const thinkStart = remaining.indexOf('<think>');
            if (thinkStart === -1) {
                parts.push({ type: 'text', content: remaining });
                break;
            }

            if (thinkStart > 0) {
                parts.push({ type: 'text', content: remaining.slice(0, thinkStart) });
            }

            const thinkEnd = remaining.indexOf('</think>', thinkStart + 7);
            if (thinkEnd === -1) {
                parts.push({
                    type: 'thought',
                    content: remaining.slice(thinkStart + 7),
                    isOpen: true
                });
                break;
            } else {
                parts.push({
                    type: 'thought',
                    content: remaining.slice(thinkStart + 7, thinkEnd),
                    isOpen: false
                });
                remaining = remaining.slice(thinkEnd + 8);
            }
        }

        return parts;
    },

    parseLiteralUserToolRequest(content: string) {
        const trimmed = content.trim();

        try {
            const parsed = JSON.parse(trimmed);
            const call = parsed?.system_call;

            if (call?.type === 'operations_list') {
                return 'The user is asking to see the complete list of available ASP-Chef operations.';
            }

            if (call?.type === 'input') {
                const start = Number(call.start);
                const end = Number(call.end);
                if (Number.isInteger(start) && Number.isInteger(end)) {
                    return `The user is asking to inspect the recipe input from line ${start} to line ${end}.`;
                }
            }

            if (call?.type === 'doc') {
                const operations = Array.isArray(call.operations)
                    ? call.operations.map((name) => String(name).trim()).filter(Boolean)
                    : [];
                if (operations.length > 0) {
                    return `The user is asking for the documentation of the ASP-Chef operation named "${operations.join(', ')}".`;
                }
            }
        } catch { /* not JSON: it can be in the other format */ }

        if (/^@@ASP_CHEF_TOOL\s+OPERATIONS\s+LIST\s*$/i.test(trimmed)) {
            return 'The user is asking to see the complete list of available ASP-Chef operations.';
        }

        const compactInputMatch = trimmed.match(/^@@ASP_CHEF_TOOL\s+INPUT\s+(\d+)-(\d+)\s*$/i);
        if (compactInputMatch) {
            return `The user is asking to inspect the recipe input from line ${compactInputMatch[1]} to line ${compactInputMatch[2]}.`;
        }

        const compactDocMatch = trimmed.match(/^@@ASP_CHEF_TOOL\s+DOC\s+(.+?)\s*$/i);
        if (compactDocMatch) {
            return `The user is asking for the documentation of the ASP-Chef operation named "${compactDocMatch[1].trim()}".`;
        }

        return null;
    },

    sanitizeUserMessage(content: string) {
        const wholeMessageRequest = AIAssistantUtils.parseLiteralUserToolRequest(content);
        if (wholeMessageRequest) return wholeMessageRequest;

        return content
            .split('\n')
            .map((line) => {
                const lineRequest = AIAssistantUtils.parseLiteralUserToolRequest(line);
                return lineRequest ?? line;
            })
            .join('\n');
    },

    cleanAssistantToolContent(content: string) {
        return content
            .replace(/<think>[\s\S]*?<\/think>/gi, '')
            .replace(/<think>[\s\S]*$/gi, '')
            .replace(/@@STOP$/gi, '')
            .trim();
    },

    /** The request in JSON of an answer, also in a code block or with a few words around it, or on the last line of a longer one. */
    find_json_request(content: string): string {
        const last = /(?:^|\n)[ \t`]*(\{\s*"system_call"\s*:\s*\{[^{}]*\}\s*\})[\s`]*$/.exec(content);
        if (last && !content.includes('```recipe')) {
            return last[1];
        }
        const found = /\{\s*"system_call"\s*:\s*\{[^{}]*\}\s*\}/.exec(content);
        return found && content.length - found[0].length <= 300 ? found[0] : content;
    },

    parseOperationNames(operationNames: string) {
        return operationNames
            .split(',')
            .map((n) => n.trim())
            .filter((n) => n.length > 0)
            .map((n) => n.replace(/^[`"']|[`"']$/g, ''));
    },

    parseAssistantToolCall(content: string) {
        const cleanedContent = this.cleanAssistantToolContent(content);

        try {
            const parsed = JSON.parse(this.find_json_request(cleanedContent));
            const call = parsed?.system_call;

            if (!call || typeof call !== 'object') return null;

            if (call.type === 'operations_list') {
                return { type: 'operations_list' };
            }

            if (call.type === 'input') {
                const start = Number(call.start);
                const end = Number(call.end);

                if (!Number.isInteger(start) || !Number.isInteger(end)) return null;
                if (start < 1 || end < start) return null;

                return { type: 'input', start, end };
            }

            if (call.type === 'doc') {
                const operations = Array.isArray(call.operations)
                    ? call.operations.map((name) => String(name).trim()).filter(Boolean)
                    : [];

                if (operations.length === 0) return null;

                return { type: 'doc', operations: operations.slice(0, 3) };
            }
        } catch { /* not JSON: it can be in the other format */ }

        if (/^@@ASP_CHEF_TOOL\s+OPERATIONS\s+LIST\s*$/i.test(cleanedContent)) {
            return { type: 'operations_list' };
        }

        const compactInputMatch = cleanedContent.match(
            /^@@ASP_CHEF_TOOL\s+INPUT\s+(\d+)-(\d+)\s*$/i
        );
        if (compactInputMatch) {
            const start = parseInt(compactInputMatch[1]);
            const end = parseInt(compactInputMatch[2]);

            if (start < 1 || end < start) return null;

            return { type: 'input', start, end };
        }

        const compactDocMatch = cleanedContent.match(/^@@ASP_CHEF_TOOL\s+DOC\s+(.+?)\s*$/i);
        if (compactDocMatch) {
            const operations = this.parseOperationNames(compactDocMatch[1]);
            if (operations.length === 0) return null;
            return { type: 'doc', operations };
        }

        return null;
    },

    async copyToClipboard(text: string) {
        try {
            await navigator.clipboard.writeText(text);
            Utils.snackbar('Copied to clipboard!', { color: 'success' });
        } catch (err) {
            console.error('Failed to copy: ', err);
        }
    },

    common_extra_options() {
        return common_extra_options();
    },

    common_logic(messages, userInput, isGenerating, _interactionCount, _generate_response) {
        return {
            editMessage(index) {
                return {
                    editingIndex: index,
                    editingContent: messages[index].content
                };
            },

            deleteMessage(index, editingIndex) {
                const newMessages = messages.filter((_, i) => i !== index);
                let newEditingIndex = editingIndex;
                if (editingIndex === index) {
                    newEditingIndex = -1;
                } else if (editingIndex > index) {
                    newEditingIndex--;
                }
                return {
                    messages: newMessages,
                    editingIndex: newEditingIndex,
                    editingContent:
                        newEditingIndex === -1 ? '' : newMessages[newEditingIndex].content
                };
            },

            saveEdit(editingIndex, editingContent) {
                if (editingIndex === -1) return { messages };
                const newMessages = messages.slice(0, editingIndex + 1);
                newMessages[editingIndex] = {
                    ...newMessages[editingIndex],
                    content: editingContent
                };
                return {
                    messages: newMessages,
                    editingIndex: -1,
                    editingContent: ''
                };
            },

            async send_message() {
                if (!userInput.trim() || isGenerating) return null;
                const newMessages = [
                    ...messages,
                    {
                        role: 'user',
                        content: AIAssistantUtils.sanitizeUserMessage(userInput.trim())
                    }
                ];
                return {
                    messages: newMessages,
                    userInput: '',
                    interactionCount: 0
                };
            }
        };
    },

    async confirmToolStep(interactionCount: number) {
        const newInteractionCount = interactionCount + 1;
        if (newInteractionCount > 3) {
            const confirmContinue = await new Promise((resolve) => {
                Utils.confirm({
                    message: `The assistant has performed ${newInteractionCount - 1} autonomous research steps. Continue?`,
                    onconfirm: () => resolve(true),
                    oncancel: () => resolve(false)
                });
            });
            if (!confirmContinue) return { stop: true, interactionCount: newInteractionCount };
        }

        return { stop: false, interactionCount: newInteractionCount };
    },

    async fetchDocumentation(operationNames: string | string[], local: boolean) {
        const names = Array.isArray(operationNames)
            ? operationNames.map((n) => String(n).trim()).filter((n) => n.length > 0)
            : this.parseOperationNames(operationNames);

        return await Promise.all(
            names.map(async (name) => {
                try {
                    const documentation = await Recipe.operation_doc(name, false, true, true);
                    return {
                        name,
                        // a local model has a small context
                        documentation: local ? shorten(compact_options(documentation), 7000) : documentation,
                        found: true
                    };
                } catch {
                    return { name, documentation: null, found: false };
                }
            })
        );
    },

    async handleAssistantToolCall(
        toolCall: any,
        interactionCount: number,
        input: string,
        local: boolean
    ) {
        if (!toolCall) return null;

        const confirmation = await this.confirmToolStep(interactionCount);
        if (confirmation.stop) return { stop: true };

        if (toolCall.type === 'operations_list') {
            const operations = Recipe.operations('');
            const systemContent = `SYSTEM: Available Operations:\n\n${operations.join(', ')}`;

            return {
                interactionCount: confirmation.interactionCount,
                systemMessage: {
                    role: 'user',
                    content: systemContent,
                    collapsed: true
                }
            };
        }

        if (toolCall.type === 'input') {
            const start = Math.max(0, toolCall.start - 1);
            const end = toolCall.end;
            const lines = input.split('\n');
            const to = Math.min(end, lines.length);
            const systemContent = `SYSTEM: Input lines ${start + 1} to ${to}:\n\n${lines.slice(start, to).join('\n')}\n\n`;

            return {
                interactionCount: confirmation.interactionCount,
                systemMessage: {
                    role: 'user',
                    content: systemContent.trim(),
                    collapsed: true
                }
            };
        }

        if (toolCall.type === 'doc') {
            let systemContent = '';
            const results = await this.fetchDocumentation(toolCall.operations, local);

            for (const res of results) {
                if (res.found) {
                    systemContent += `SYSTEM: Documentation for "${res.name}":\n\n${res.documentation}\n\n`;
                } else {
                    const similar = similar_operations(res.name, Recipe.operations(''));
                    systemContent += `SYSTEM: Documentation for "${res.name}" not found.${similar.length > 0 ? ` Similar operations: ${similar.join(', ')}.` : ''}\n\n`;
                }
            }

            return {
                interactionCount: confirmation.interactionCount,
                systemMessage: {
                    role: 'user',
                    content: systemContent.trim(),
                    collapsed: true
                }
            };
        }

        return null;
    }
};