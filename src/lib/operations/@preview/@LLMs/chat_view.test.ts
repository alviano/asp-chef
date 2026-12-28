import {describe, expect, it, vi} from 'vitest';
import {AIAssistantUtils} from './ai_assistant';
import {goes_round, last_thought, loop_start, loop_watcher, paced, rows_of} from './chat_view';

describe('requests of a remote model', () => {
    const doc = '{"system_call":{"type":"doc","operations":["Graph"]}}';
    const input = '{"system_call":{"type":"input","start":1,"end":80}}';
    const requests = (answer: string) => AIAssistantUtils.parseAssistantToolCalls(answer);
    it.each([doc, `\`\`\`json\n${doc}\n\`\`\``, `I read it first.\n${doc}`, `<think>hm</think>\n${doc}\nThen I answer.`, '@@ASP_CHEF_TOOL DOC Graph'])('are found in %s', answer => {
        expect(requests(answer)).toEqual([{type: 'doc', operations: ['Graph']}]);
    });

    it('are not the examples of a long answer', () => {
        expect(requests(`${'Words of an answer. '.repeat(20)}${doc}`)).toEqual([]);
    });

    it('can be the last lines of a long answer', () => {
        expect(requests(`${'Let me think. '.repeat(50)}\n${doc}`)).toMatchObject([{type: 'doc'}]);
        expect(requests(`${'Let me think. '.repeat(50)}\n${input}\n${doc}`)).toMatchObject([{type: 'input'}, {type: 'doc'}]);
        expect(requests(`${doc}${' So it is.'.repeat(50)}`)).toEqual([]);
        expect(requests(`${'Let me think. '.repeat(50)}\n\`\`\`recipe\n- remove: 1\n\`\`\`\n${doc}`)).toEqual([]);
    });

    it('can be more than one', () => {
        const table = '{"system_call":{"type":"doc","operations":["Table", "Graph", "a", "b"]}}';
        expect(requests(`${doc}\n${input}\n${table}\n${input}`)).toEqual([{type: 'input', start: 1, end: 80}, {type: 'doc', operations: ['Graph', 'Table', 'a', 'b']}]);
        expect(requests(`${doc}\n{"system_call":{"type":"input","start":9,"end":1}}`)).toEqual([{type: 'doc', operations: ['Graph']}]);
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

it('what comes before an answer is one row', () => {
    const user = (content: string) => ({role: 'user', content});
    const model = (content: string, step?: string) => ({role: 'assistant', content, step});
    expect(rows_of([user('Hi'), model('a', 'Asked for x'), user('SYSTEM: x'), model('b', 'Asked for x'), user('SYSTEM: x'), model('c', 'First draft'), user('SYSTEM: y'), model('Hello'),
        user('SYSTEM: alone')])).toEqual([
        {type: 'message', index: 0},
        {type: 'steps', index: 1, indexes: [1, 2, 3, 4, 5, 6], label: 'Asked for x (2 times) · First draft'},
        {type: 'message', index: 7},
        {type: 'steps', index: 8, indexes: [8], label: 'Given by ASP Chef'},
    ]);
    expect(rows_of([])).toEqual([]);
});

describe('a text that repeats itself', () => {
    const piece = 'I will follow the instructions.\nI will not add any other text.\n';

    it('is found, and where', () => {
        const start = 'What to remove?';
        expect(loop_start(start + piece.repeat(20))).toBe(start.length + piece.length);
        expect(loop_start(start + piece.repeat(20) + piece.slice(0, 17))).toBe(start.length + piece.length);     // in the middle of a piece
        expect(loop_start(start + 'x'.repeat(700))).toBeLessThanOrEqual(start.length + 1);
    });

    it('is not a text with similar lines', () => {
        expect(loop_start(start_of(3))).toBeUndefined();
        expect(loop_start(Array.from({length: 200}, (_, i) => `link(${i},${i + 1}).`).join('\n'))).toBeUndefined();
        expect(loop_start('')).toBeUndefined();
        expect(loop_start(`| a | b |\n|${'-'.repeat(40)}|${'-'.repeat(40)}|\n`)).toBeUndefined();
    });

    it('goes round the same sentence, with others in between', () => {
        const round = (times: number) => Array.from({length: times}, (_, i) => `Wait, one more check: ${i}.\n"Which ingredient would you like to remove?"\nOk.\n`).join('');
        expect(goes_round(round(9))).toBe(false);
        expect(goes_round(round(10))).toBe(true);
        expect(goes_round('Ok.\n'.repeat(50))).toBe(false);
        const same = (how_many: number) => Array.from({length: how_many}, (_, i) => `I will ensure the answer is x${i}.\n`).join('');
        expect(goes_round(same(14))).toBe(false);
        expect(goes_round(same(16))).toBe(true);
        expect(goes_round(Array.from({length: 40}, (_, i) => `n${i} -> n${i + 7}: an edge\nreach(a,b) :- link(a, c${i}), d.\n`).join(''))).toBe(false);
        expect(loop_watcher()(round(10))).toBeUndefined();      // of an answer
        expect(loop_watcher()(round(10), true)).toBeDefined();
        const ready = (how_many: number) => Array.from({length: how_many}, (_, i) => `Fact ${i} is there.\n${['Ready.', 'I will write the response.', 'Proceeds.', '[Output Generation]'][i % 4]}\n`).join('');
        expect(goes_round(ready(14))).toBe(false);
        expect(goes_round(ready(15))).toBe(true);
        expect(loop_watcher(200, 1000)('Some thoughts. '.repeat(60) + 'x', true)).toBeUndefined();
        expect(loop_watcher(200, 1000)(Array.from({length: 300}, (_, i) => `t${i}`).join(' '), true)).toBeDefined();
        expect(last_thought('First.\n**Second** one.\n\n```\nThi')).toBe('Second one.');
        expect(last_thought('Fir')).toBe('');
    });

    it('is looked for only now and then', () => {
        const look = loop_watcher(200);
        expect(look(piece.repeat(20))).toBeDefined();
        expect(look(`${piece.repeat(20)}I`)).toBeUndefined();
    });

    const start_of = (times: number) => piece.repeat(times);
});
