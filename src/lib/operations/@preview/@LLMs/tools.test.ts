import {describe, expect, it} from 'vitest';
import {AIAssistantUtils} from './ai_assistant';
import {request_messages} from './local_assistant_prompt';
import {calls_text} from './tools';

const calls_of = (content: string) => AIAssistantUtils.parseAssistantToolCalls(content);

describe('The calls of tools', () => {
    it('arrive in pieces, and are the requests of the chat', () => {
        const text = calls_text([{index: 0, name: 'read_input', arguments: ''}, {index: 0, arguments: '{"start": 1, '}, {index: 0, arguments: '"end": 80}'},
            {index: 1, name: 'run_program', arguments: '{"program":"a.\\n{b}."}'}, {index: 2, name: 'read_documentation', arguments: '{"operations":["Graph"]}'}]);
        expect(calls_of(text)).toEqual([{type: 'run', program: 'a.\n{b}.'}, {type: 'input', start: 1, end: 80}, {type: 'doc', operations: ['Graph']}]);
        expect(calls_text([{index: 0, name: 'other', arguments: '{}'}, {index: 1, name: 'read_input', arguments: '{"sta'}])).toBe('');
    });

    it('go back with their results, after the only question', async () => {
        const {messages} = await request_messages({
            system: 'You help.', recipe: async () => 'the recipe', input: undefined, has_hidden_input: true, models: null, errors: [], context_size: 10000, max_tokens: 100, calls_of,
            history: [
                {role: 'user', content: 'Before'}, {role: 'assistant', content: 'Yes'}, {role: 'user', content: 'read the input'},
                {role: 'assistant', content: '<think>Hm</think>{"system_call":{"type":"input","start":1,"end":80}}'}, {role: 'user', content: 'SYSTEM: Input lines 1 to 1:\n\na.'},
                {role: 'assistant', content: 'A draft'}, {role: 'user', content: 'SYSTEM: Check it'},
            ],
        }) as any;
        expect(messages.map(({role}) => role)).toEqual(['system', 'user', 'assistant', 'user', 'assistant', 'tool', 'assistant', 'user']);
        expect(messages[1].content).toBe('Before');
        expect(messages[3].content).toMatch(/not shown to you[^]*the recipe[^]*--- QUESTION ---\nread the input$/);
        expect(messages[4].tool_calls).toEqual([{id: messages[5].tool_call_id, type: 'function', function: {name: 'read_input', arguments: '{"start":1,"end":80}'}}]);
        expect(messages[5].content).toBe('Input lines 1 to 1:\n\na.');
        expect(messages[7].content).toBe('Check it');
        expect(JSON.stringify(messages).match(/read the input/g)).toHaveLength(1);
    });
});
