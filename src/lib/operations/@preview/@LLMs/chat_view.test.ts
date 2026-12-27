import {describe, expect, it, vi} from 'vitest';
import {AIAssistantUtils} from './ai_assistant';
import {paced} from './chat_view';

describe('requests of a remote model', () => {
    const doc = '{"system_call":{"type":"doc","operations":["Graph"]}}';
    it.each([doc, `\`\`\`json\n${doc}\n\`\`\``, `I read it first.\n${doc}`, `<think>hm</think>\n${doc}\nThen I answer.`])('are found in %s', answer => {
        expect(AIAssistantUtils.parseAssistantToolCall(answer)).toEqual({type: 'doc', operations: ['Graph']});
    });

    it('are not the examples of a long answer', () => {
        expect(AIAssistantUtils.parseAssistantToolCall(`${'Words of an answer. '.repeat(20)}${doc}`)).toBeNull();
    });

    it('can be the last line of a long answer', () => {
        expect(AIAssistantUtils.parseAssistantToolCall(`${'Let me think. '.repeat(50)}\n${doc}`)).toMatchObject({type: 'doc'});
        expect(AIAssistantUtils.parseAssistantToolCall(`${doc}${' So it is.'.repeat(50)}`)).toBeNull();
        expect(AIAssistantUtils.parseAssistantToolCall(`${'Let me think. '.repeat(50)}\n\`\`\`recipe\n- remove: 1\n\`\`\`\n${doc}`)).toBeNull();
    });

    it('have at most 3 operations', () => {
        expect(AIAssistantUtils.parseAssistantToolCall('{"system_call":{"type":"doc","operations":["a","b","c","d"]}}')?.operations).toEqual(['a', 'b', 'c']);
    });
});

it('an answer is shown a few times each second, and to its end', () => {
    vi.useFakeTimers();
    const seen: number[] = [];
    const shown = paced((value: number) => seen.push(value), 100);
    for (let i = 1; i <= 100; i++) {
        shown.set(i);
        vi.advanceTimersByTime(10);
    }
    expect(seen.length).toBeLessThan(12);
    shown.set(101);
    shown.flush();
    vi.advanceTimersByTime(500);
    expect(seen.at(-1)).toBe(101);
    expect(new Set(seen).size).toBe(seen.length);
    vi.useRealTimers();
});
