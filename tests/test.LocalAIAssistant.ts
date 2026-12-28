import { expect, test } from '@playwright/test';
import { compress } from 'dumbo-svelte/compress';

/*
 * The assistant with a service worker made for the test: it speaks the protocol of web-llm, without GPU and downloads.
 * `answers`: what the model says, one for each request; {error} is thrown while it reads the prompt.
 */
type Answer = string | { error: string } | { text: string, reason: string };
interface Setup { answers?: Answer[], asleep?: boolean, load_error?: string, gpu?: 'none' | 'no f16' }

const COMMON_OPTIONS = { stop: false, apply: true, show: true, readonly: false, hide_header: false };
const MODEL = 'Qwen3.5-2B-q4f16_1-MLC';
const OPTIONS = { ...COMMON_OPTIONS, system_prompt: '', model: MODEL, height: 300, temperature: 0.3, max_tokens: 512, context_ingredients: 0, repetition_penalty: 1.05, top_p: 0.95 };

async function open(page, setup: Setup = {}, { rules = '{in(X)} :- node(X).', options = {} } = {}) {
    await page.addInitScript(({ answers, asleep, load_error, gpu }: Setup) => {
        const sent = (window as any).sent = [] as any[];
        const channel = new BroadcastChannel('kitchen_state_channel');
        let state = { activeModel: null, isBusy: false, isLoading: false, progressText: '', progress: 0 } as any;
        let awake = !asleep;
        let chunks: any[] = [];
        channel.onmessage = ({ data }) => {
            if (!awake) return;
            if (data.type === 'KITCHEN_MUTATE_STATE') state = { ...state, ...data.payload };
            channel.postMessage({ type: 'KITCHEN_STATE_UPDATE', state });
        };
        const reply = (kind: string, uuid: string, content: unknown) => setTimeout(() => container.onmessage?.({ data: { kind, uuid, content } }), 5);
        const worker = {
            postMessage({ kind, uuid, content }: any) {
                awake = true;
                if (kind === 'keepAlive') return reply('heartbeat', uuid, null);
                sent.push({ kind, content });
                if (kind === 'reload') {
                    if (load_error) return reply('throw', uuid, load_error);
                    return setTimeout(() => reply('return', uuid, null), 700);
                }
                if (kind === 'interruptGenerate') {
                    chunks = [{ choices: [{ delta: {}, finish_reason: 'abort' }] }];
                }
                if (kind === 'chatCompletionStreamInit') {
                    const answer = answers!.shift() ?? 'No more answers';
                    if (typeof answer === 'object' && 'error' in answer) {
                        chunks = [answer];
                    } else {
                        const { text, reason } = typeof answer === 'string' ? { text: answer, reason: 'stop' } : answer;
                        chunks = [...text.split(/(?<= )/).map(content => ({ choices: [{ delta: { content } }] })), { choices: [{ delta: {}, finish_reason: reason }] }];
                    }
                }
                if (kind === 'completionStreamNextChunk') {
                    const chunk = chunks.shift();
                    return chunk?.error ? reply('throw', uuid, chunk.error) : reply('return', uuid, chunk);
                }
                reply('return', uuid, null);
            },
        };
        const registration = { active: worker, unregister: async () => true };
        const container = { controller: worker, ready: Promise.resolve(registration), register: async () => registration, getRegistrations: async () => [registration], onmessage: null as any };
        Object.defineProperty(navigator, 'serviceWorker', { value: container });
        Object.defineProperty(navigator, 'gpu', { value: { requestAdapter: async () => gpu === 'none' ? null : { features: new Set(gpu === 'no f16' ? [] : ['shader-f16']) } } });
    }, { answers: [], ...setup });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    const recipe = [
        { id: 'S', operation: 'Search Models', options: { ...COMMON_OPTIONS, rules, number: 0, raises: false, input_as_constraints: false, decode_predicate: '__base64__', echo_encoded_content: false, height: 100 } },
        { id: 'AI', operation: '@preview/@LLMs/Local AI Assistant', options: { ...OPTIONS, ...options } },
    ];
    await page.goto(`/#${compress({ version: 2, input: ['node(1..2).'], recipe })}%21`);
    await expect(page.getByText('Kitchen Closed')).toBeVisible({ timeout: 20000 });
    return errors;
}

const load = async (page) => {
    await page.getByRole('button', { name: 'Load Chef' }).click();
    await expect(page.getByText('Kitchen Online')).toBeVisible({ timeout: 10000 });
};
const ask = async (page, question: string) => {
    await page.getByPlaceholder('Ask your Sous-Chef...').fill(question);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
};
const requests = (page) => page.evaluate(() => (window as any).sent.filter(({ kind }) => kind === 'chatCompletionStreamInit').map(({ content }) => content.request));

test.describe('@LLMs/Local AI Assistant', () => {
    test('shows that it loads, also if the browser stopped the worker', async ({ page }) => {
        const errors = await open(page, { asleep: true });
        await page.getByRole('button', { name: 'Load Chef' }).click();
        await expect(page.getByText('Prep...')).toBeVisible({ timeout: 600 });
        await expect(page.getByText('Kitchen Online')).toBeVisible({ timeout: 10000 });
        const reload = await page.evaluate(() => (window as any).sent.find(({ kind }) => kind === 'reload').content);
        expect(reload).toMatchObject({ modelId: [MODEL], chatOpts: [{ context_window_size: 8192 }] });
        expect(errors).toEqual([]);
    });

    test('says why a model cannot be loaded', async ({ page }) => {
        const errors = await open(page, { load_error: 'ModelNotFoundError: Cannot find model record in appConfig for x.' });
        await page.getByRole('button', { name: 'Load Chef' }).click();
        await expect(page.getByTestId('LocalAIAssistant-problem')).toContainText('no model with this name');
        await expect(page.getByRole('button', { name: 'Load Chef' })).toBeVisible();
        expect(errors).toEqual([]);
    });

    test('without a GPU says it before the download', async ({ page }) => {
        await open(page, { gpu: 'none' });
        await expect(page.getByTestId('LocalAIAssistant-problem')).toContainText('WebGPU');
    });

    test('proposes the version of the model that the GPU can run', async ({ page }) => {
        await open(page, { gpu: 'no f16' });
        await expect(page.getByRole('button', { name: 'Load Chef' })).toBeDisabled();
        await page.getByRole('button', { name: 'Use Qwen3.5-2B-q4f32_1-MLC' }).click();
        await expect(page.getByTestId('LocalAIAssistant-problem')).toBeHidden();
        await load(page);
    });

    test('stops a model that repeats itself', async ({ page }) => {
        await open(page, { answers: ['The same again. '.repeat(300)] });
        await load(page);
        await ask(page, 'Hi');
        await expect(page.getByText('started to repeat itself, and it was stopped')).toBeVisible();
        expect((await page.locator('.chat-content').last().innerText()).length).toBeLessThan(100);
    });

    test('says which models can suggest ingredients, and asks only them', async ({ page }) => {
        const hint = page.getByText('Models of 4B or more can also suggest ingredients');
        await open(page, { answers: ['Fine.', 'Good.'] });
        await expect(hint).toBeVisible();
        await load(page);
        await ask(page, 'Hi');
        await expect(page.getByText('Fine.', { exact: true })).toBeVisible();
        await page.getByRole('combobox', { name: 'Model', exact: true }).fill('Qwen3.5-4B-q4f16');
        await page.getByRole('option').first().click();
        await page.getByRole('button', { name: 'Clear', exact: true }).click();
        await expect(page.getByText('Load the model to ask questions')).toBeVisible();
        await expect(hint).toHaveCount(0);
        await load(page);
        await ask(page, 'Hi');
        await expect(page.getByText('Good.', { exact: true })).toBeVisible();
        const [small, large] = await requests(page);
        expect(small.messages[0].content).not.toContain('```recipe');
        expect(large.messages[0].content).toContain('```recipe');
        expect(large.messages[0].content).not.toContain('- remove: 3');     // only larger models
    });

    test('tells the model the operations, the recipe and the models that arrive', async ({ page }) => {
        const errors = await open(page, { answers: ['Use **Select Predicates** here.'] });
        await load(page);
        await ask(page, 'How do I keep only in/1?');
        await expect(page.getByText('Use Select Predicates here.')).toBeVisible();
        const [{ messages, extra_body }] = await requests(page);
        expect(messages[0].content).toMatch(/^- Select Predicates: \w+/m);
        expect(messages[0].content).not.toContain('@deprecated');
        expect(messages.at(-1).content).toMatch(/How do I keep only in\/1\?$/);
        expect(messages.at(-1).content).toContain('{in(X)} :- node(X).');
        expect(messages.at(-1).content).toMatch(/4 models arrive here; the first 3:\nnode\(1\)\. node\(2\)\./);
        expect(extra_body).toEqual({ enable_thinking: false });
        expect(errors).toEqual([]);
    });

    test('gives the documentation with the options, also if the request is not exact', async ({ page }) => {
        await open(page, { answers: ['@@ASP_CHEF_TOOL select predicates', 'The option is predicates.'] });
        await load(page);
        await ask(page, 'How?');
        await expect(page.getByText('The option is predicates.')).toBeVisible();
        const [, { messages }] = await requests(page);
        expect(messages.at(-1).content).toContain('Documentation for "Select Predicates"');
        expect(messages.at(-1).content).toMatch(/^- predicates \(default/m);
    });

    test('sends less of the recipe if it does not fit', async ({ page }) => {
        const too_long = { error: 'ContextWindowSizeExceededError: Prompt tokens exceed context window size: number of prompt tokens: 13331; context window size: 4096' };
        const errors = await open(page, { answers: [too_long, 'It has many edges.'] }, { rules: Array.from({ length: 700 }, (_, i) => `edge(${i},${i + 1}).`).join('\n') });
        await load(page);
        await ask(page, 'What does it do?');
        await expect(page.getByText('It has many edges.')).toBeVisible();
        await expect(page.getByText('Not everything fits in the memory of the model')).toBeVisible();
        const [first, second] = (await requests(page)).map(({ messages }) => messages.at(-1).content.length);
        expect(second).toBeLessThan(first);
        expect(errors).toEqual([]);
    });

    test('says when an answer is cut', async ({ page }) => {
        await open(page, { answers: [{ text: 'It starts well', reason: 'length' }] });
        await load(page);
        await ask(page, 'Why?');
        await expect(page.getByText('The answer is not complete')).toBeVisible();
    });

    test('a model lost with the GPU can be loaded again', async ({ page }) => {
        const errors = await open(page, { answers: ['One.', 'Two.'] });
        await load(page);
        await ask(page, 'First?');
        await expect(page.getByText('One.', { exact: true })).toBeVisible();
        await page.evaluate(() => { (window as any).sent.length = 0; });
        // the next answer finds the model disposed; as in web-llm, only an explicit unload makes it load again
        await page.evaluate(() => {
            const worker = navigator.serviceWorker.controller as any;
            const post = worker.postMessage;
            let unloaded = false;
            worker.postMessage = (message: any) => {
                unloaded ||= message.kind === 'unload';
                if (message.kind === 'chatCompletionStreamInit' && !unloaded) {
                    setTimeout(() => (navigator.serviceWorker as any).onmessage({ data: { kind: 'throw', uuid: message.uuid, content: 'Error: The current Object has already been disposed' } }), 5);
                    return;
                }
                post(message);
            };
        });
        await ask(page, 'Second?');
        await expect(page.getByTestId('LocalAIAssistant-problem')).toContainText('The model was closed');
        await expect(page.getByText('Kitchen Closed')).toBeVisible();
        // a change of the recipe does not remove the message
        await page.getByTestId('SearchModels-rules').locator('.cm-content').click();
        await page.keyboard.type('% ');
        await page.waitForTimeout(500);
        await expect(page.getByTestId('LocalAIAssistant-problem')).toContainText('The model was closed');
        await load(page);
        await expect(page.getByTestId('LocalAIAssistant-problem')).toBeHidden();
        await ask(page, 'Again?');
        await expect(page.getByText('Two.', { exact: true })).toBeVisible();
        expect(errors).toEqual([]);
    });
});
