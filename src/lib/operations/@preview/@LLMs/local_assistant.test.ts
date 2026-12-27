import {describe, expect, it} from 'vitest';
import {explain, f32_version} from './local_model_errors';
import {clean_answer, compact_options, models_text, operations_list, relevant_operations, request_messages, shorten, similar_operations, system_message, tool_call, type ChatMessage, predicates_of} from './local_assistant_prompt';

describe('errors of the local model', () => {
    it('are explained also when they are text, as those of the service worker', () => {
        expect(explain('ContextWindowSizeExceededError: Prompt tokens exceed context window size: number of prompt tokens: 13331').too_long).toBe(true);
        expect(explain(new Error('The current Object has already been disposed')).lost).toBe(true);
        expect(explain('OperationError: A valid external Instance reference no longer exists.').lost).toBe(true);
        expect(explain('Error: Unable to find a compatible GPU. This issue might be because').message).toContain('WebGPU');
        expect(explain('ModelNotFoundError: Cannot find model record in appConfig for my-model.').message).toContain('no model with this name');
        expect(explain('ShaderF16SupportError: This model requires WebGPU extension shader-f16').needs_f32).toBe(true);
    });

    it('that are unknown are shown as they are', () => {
        expect(explain('Something else').message).toBe('Something else');
        expect(explain(new TypeError('x is not a function')).message).toBe('TypeError: x is not a function');
        expect(explain(undefined).message).toBe('undefined');
    });

    it('f32_version: only if there is one', () => {
        expect(f32_version('A-q4f16_1-MLC', ['A-q4f16_1-MLC', 'A-q4f32_1-MLC'])).toBe('A-q4f32_1-MLC');
        expect(f32_version('A-q4f16_1-MLC', ['A-q4f16_1-MLC'])).toBeUndefined();
        expect(f32_version('A-q4f32_1-MLC', ['A-q4f32_1-MLC'])).toBeUndefined();
    });
});

describe('requests of the model', () => {
    const operations = ['Search Models', 'Select Predicates', 'Select Model', '@dumbo/Apply Template', '@deprecated/Select'];

    it('are understood also if they are not exact', () => {
        for (const answer of ['@@ASP_CHEF_TOOL DOC Select Predicates', '@@ASP_CHEF_TOOL Select Predicates', '@@asp_chef_tool doc `select predicates` @@STOP',
            '<think>I need it</think>\nLet me check.\n@@ASP_CHEF_TOOL DOC <SelectPredicates>\nThen I answer.']) {
            expect(tool_call(answer, operations), answer).toEqual({type: 'doc', operations: ['Select Predicates']});
        }
        expect(tool_call('@@ASP_CHEF_TOOL INPUT 1-80', operations)).toEqual({type: 'input', start: 1, end: 80});
        expect(tool_call('@@ASP_CHEF_TOOL OPERATIONS LIST', operations)).toEqual({type: 'operations_list'});
        expect(tool_call('@@ASP_CHEF_TOOL DOC Nothing', operations)).toEqual({type: 'doc', operations: ['Nothing']});
    });

    it('are not in other answers', () => {
        for (const answer of ['Use Select Predicates.', '', '@@ASP_CHEF_TOOL INPUT 9-2', '@@ASP_CHEF_TOOL DOC', '<think>@@ASP_CHEF_TOOL DOC Select Model</think>Done',
            `${'Use Select Model, with the option for the second one. '.repeat(4)}\n\n@@ASP_CHEF_TOOL DOC Select Model`]) {
            expect(tool_call(answer, operations), answer).toBeNull();
        }
    });

    it('are removed after an answer', () => {
        expect(clean_answer('Use **Graph**.\n\n@@ASP_CHEF_TOOL GRAPH node(1).')).toBe('Use **Graph**.');
        expect(clean_answer('<think>@@ASP_CHEF_TOOL DOC Graph</think>Use **Graph**.')).toBe('<think>@@ASP_CHEF_TOOL DOC Graph</think>Use **Graph**.');
        expect(clean_answer('@@ASP_CHEF_TOOL DOC Graph')).toBe('@@ASP_CHEF_TOOL DOC Graph');
    });

    it('similar_operations: for names that do not exist', () => {
        expect(similar_operations('Select Atoms', operations)).toEqual(['Select Predicates', 'Select Model']);
        expect(similar_operations('xy', operations)).toEqual([]);
    });
});

describe('what the model is told', () => {
    const history: ChatMessage[] = [
        {role: 'user', content: 'first question'}, {role: 'assistant', content: '<think>hmm</think>first answer'},
        {role: 'user', content: 'lost question'}, {role: 'assistant', content: '', error: 'The model was closed'},
        {role: 'user', content: 'How?'},
    ];
    const base = {system: 'S', history, input: 'node(1..2).', models: [['a', 'b(1)'], ['a']], errors: [] as string[], context_size: 8192, max_tokens: 1024};

    it('the recipe, the models and the errors, with the last question', async () => {
        const {messages, shortened} = await request_messages({...base, errors: ['Ingredient #1 (Search Models): syntax error'], recipe: async () => '- operation: Nop'});
        expect(shortened).toBe(false);
        expect(messages.map(({role}) => role)).toEqual(['system', 'user', 'assistant', 'user', 'user']);
        expect(messages[2].content).toBe('first answer');
        expect(messages[4].content).toMatch(/node\(1\.\.2\)\.[^]*- operation: Nop[^]*2 models arrive here:\na\. b\(1\)\.\n§\na\.[^]*#1 \(Search Models\): syntax error[^]*How\?$/);
    });

    it('fits in the context, also after it did not', async () => {
        const recipe = async (max: number) => `- rules: ${shorten('edge(1,2). '.repeat(5000), max)}`;
        const length = async (scale: number, context_size = 8192) => {
            const {messages, shortened} = await request_messages({...base, recipe, scale, context_size, models: [Array(9000).fill('a')], history: Array(60).fill({role: 'user', content: 'x'.repeat(900)})});
            expect(shortened).toBe(true);
            expect(messages.at(-1).role).toBe('user');
            return messages.reduce((sum, {content}) => sum + content.length, 0);
        };
        const [whole, half, small] = [await length(1), await length(0.5), await length(1, 2048)];
        expect(whole).toBeLessThan(8192 * 3.5);
        expect(half).toBeLessThan(whole * 0.7);
        expect(small).toBeLessThan(half);
    });

    it('the operations that share words with the question', async () => {
        const descriptions = {'Select Model': 'Selects one model', Graph: 'Shows one model as a graph', 'Parse CSV': 'Maps CSV content to facts', 'Generate CSV': 'Maps facts to CSV', '@dumbo/Graph': 'A graph'};
        expect(relevant_operations('Show the output as graphs', descriptions)).toEqual(['Graph']);
        expect(relevant_operations('How do I read a CSV file?', descriptions)).toEqual(['Parse CSV', 'Generate CSV']);
        expect(relevant_operations('What is this?', descriptions)).toEqual([]);
        const {messages} = await request_messages({...base, help: ['Graph\nShows one model'], recipe: async () => ''});
        expect(messages.at(-1).content).toContain('Graph\nShows one model');
    });

    it('nothing arrives if the recipe stopped', async () => {
        const {messages} = await request_messages({...base, models: undefined, recipe: async () => ''});
        expect(messages.at(-1).content).toContain('stopped before the assistant');
        expect(messages.at(-1).content).toContain('(no ingredients)');
    });

    it('the operations, without those with a prefix', () => {
        const list = operations_list({'Select Model': 'Selects one model', '@dumbo/X': 'x', '&r/mine': 'm', Long: 'l'.repeat(300)});
        expect(list.split('\n')[0]).toBe('- Select Model: Selects one model');
        expect(list).not.toMatch(/dumbo|mine/);
        expect(list.length).toBeLessThan(200);
        expect(system_message('You are.', list)).toContain(list);
        const long_list = operations_list({'Select Model': 'Selects one model', '@dumbo/X': 'x', '@deprecated/Y': 'y', '&r/mine': 'm'}, () => []);
        expect(long_list).toMatch(/There are also these.*: @dumbo\/X$/);
        const descriptions = {Graph: 'Shows a graph', '@LLMs/Register API Key': 'Registers a key', '@LLMs/Config': 'c'};
        expect(relevant_operations('add "register api key" to the graph', descriptions)).toEqual(['@LLMs/Register API Key', 'Graph']);
        expect(relevant_operations('add a key', descriptions)).toEqual([]);
    });

    it('models: the first ones', () => {
        expect(models_text([], 100)).toBe('No models arrive here.');
        expect(models_text([[]], 100)).toBe('1 model arrives here:\n(empty model)');
        expect(models_text(Array(5).fill(['a']), 100)).toBe('5 models arrive here; the first 3:\na.\n§\na.\n§\na.');
        expect(models_text([Array(500).fill('a'), ['b']], 300).length).toBeLessThan(400);
    });

    it('the options of the documentation in a few characters', () => {
        const json = JSON.stringify({number: {default: 1, description: 'How many', type: 'number'}, at: {pred: {default: '@x', description: 'Name', type: 'string'}}}, null, 2);
        expect(compact_options(`Text\n\n\`\`\`json\n${json}\n\`\`\``)).toBe('Text\n\n- number (default 1): How many\n- at.pred (default "@x"): Name');
        expect(compact_options('Text\n\n```json\nundefined\n```')).toBe('Text\n\n```json\nundefined\n```');
    });
});

it('the predicates of the models have no values', () => {
    const atom = (predicate: string, ...terms: string[]) => ({str: '', predicate, terms});
    expect(predicates_of([[atom('link', 'secret', 'b'), atom('link', 'b', 'c')], [atom('a'), {...atom('n', 'x'), strongly_negated: true}, {}]])).toEqual(['link/2', 'a/0', '-n/1']);
    expect(predicates_of([Array.from({length: 45}, (_, i) => atom(`p${i}`))])).toHaveLength(41);
    expect(predicates_of([])).toEqual([]);
});
