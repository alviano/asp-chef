import { expect, test } from '@playwright/test';
import { compress } from 'dumbo-svelte/compress';

const COMMON_OPTIONS = { stop: false, apply: true, show: true, readonly: false, hide_header: false };
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const SERVER = 'https://llm.test/v1';
const say = (content: string, reason: string | null = null) => `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: reason }] })}\n\n`;
const problem = (message: string, status: number) => ({ status, body: JSON.stringify({ error: { message } }) });
type Answer = string | { status: number, body: string };

/** The assistant with a server that gives `answers`, one for each request; the requests are returned. */
async function open(page, answers: Answer[], { options = {}, rules = 'a. {b}.', key = true, input = 'from_the_input.' } = {}) {
    const sent: any[] = [];
    const server = (options as any).server ?? SERVER;
    await page.route(`${server}/**`, route => {
        if (route.request().method() === 'OPTIONS') return route.fulfill({ headers: CORS });
        if (/\/(models|tags)$/.test(route.request().url())) return route.fulfill({ status: 404, headers: CORS });      // not a question
        sent.push({ ...route.request().postDataJSON(), authorization: route.request().headers().authorization });
        const answer = answers.shift() ?? say('No more answers');
        const { status, body } = typeof answer === 'string' ? { status: 200, body: answer } : answer;
        return route.fulfill({ status, body, headers: { ...CORS, 'content-type': 'text/event-stream' } });
    });
    if (key) await page.addInitScript(name => sessionStorage.setItem('@LLMs/API keys', JSON.stringify({ [name]: 'KEY-OF-THE-TEST' })), server);
    const recipe = [
        { id: 'S', operation: 'Search Models', options: { ...COMMON_OPTIONS, rules, number: 0, raises: false, input_as_constraints: false, decode_predicate: '__base64__', echo_encoded_content: false, height: 100 } },
        { id: 'AI', operation: '@preview/@LLMs/Remote AI Assistant', options: { ...COMMON_OPTIONS, system_prompt: 'You help.', server_type: 'OpenAI', server, endpoint: 'chat/completions', model: 'm', height: 300, temperature: 20, max_tokens: 1024, context_ingredients: 0, ...options } },
    ];
    await page.goto(`/#${compress({ version: 2, input: [input], recipe })}%21`);
    await expect(page.getByTestId('RemoteAIAssistant-status')).toBeVisible({ timeout: 20000 });
    return sent;
}

const ask = async (page, question: string) => {
    await page.getByPlaceholder('Ask your Remote Sous-Chef...').fill(question);
    await page.getByRole('button', { name: 'Send', exact: true }).click();
};
/** The chat has followed the answer to its end: before, a click so quick can miss a button that is moving. */
const settled = (page) => expect.poll(() => page.locator('.chat-box').evaluate(box => Math.round(box.scrollHeight - box.scrollTop - box.clientHeight))).toBeLessThan(2);
/** The last message, or the last results of tools. */
const last = (request) => request.messages.slice(Math.min(request.messages.findLastIndex(({ role }) => role !== 'tool') + 1, request.messages.length - 1)).map(({ content }) => content).join('\n');

test.describe('@LLMs/Remote AI Assistant', () => {
    test('sends the operations and the recipe, not the input but its predicates', async ({ page }) => {
        const sent = await open(page, [`: OPENROUTER PROCESSING\n\n${say('Use **Graph**.', 'stop')}data: [DONE]\n\n`], { input: 'from_the_names(the_value). other.' });
        await expect(page.getByTestId('RemoteAIAssistant-status')).toHaveText('Questions go to llm.test');
        await ask(page, 'Show a graph');
        await expect(page.getByText('Use Graph.')).toBeVisible();
        await expect(page.getByText('Error parsing')).toHaveCount(0);
        expect(sent[0].authorization).toBe('Bearer KEY-OF-THE-TEST');
        expect(sent[0].temperature).toBeCloseTo(0.2);
        expect(sent[0].messages[0].content).toMatch(/^You help\.[^]*^- Graph: /m);
        expect(sent[0].messages[0].content).toMatch(/^- Filter: .*\(options: pattern\)$/m);
        expect(last(sent[0])).toContain('a. {b}.');
        expect(last(sent[0])).toContain('Show a graph');
        expect(JSON.stringify(sent[0])).not.toContain('from_the_input');
        expect(JSON.stringify(sent[0])).not.toContain('models arrive');
        expect(last(sent[0])).toContain('There are facts in input, not shown to you');     // or it invents some
        expect(JSON.stringify(sent[0])).not.toContain('the_value');
        expect(last(sent[0])).toMatch(/Input: from_the_names\/1, other\/0\nAfter #1: [^\n]*b\/0/);
    });

    test('sends the usual instructions if the recipe has none', async ({ page }) => {
        const sent = await open(page, [say('Fine')], { options: { system_prompt: undefined } });
        await ask(page, 'How?');
        await expect(page.getByText('Fine', { exact: true })).toBeVisible();
        expect(sent[0].messages[0].content).toMatch(/^You are the "ASP Chef Sous-Chef"/);
        expect(sent[0].messages[0].content).not.toMatch(/^undefined/m);
    });

    test('sends the input and the models if the user wants', async ({ page }) => {
        const sent = await open(page, [say('Fine')], { options: { send_data: true } });
        await ask(page, 'How?');
        await expect(page.getByText('This recipe sends also its input')).toBeVisible();      // the option can come from others
        expect(sent).toEqual([]);
        await page.getByRole('button', { name: 'OK' }).click();
        await expect(page.getByText('Fine', { exact: true })).toBeVisible();
        expect(last(sent[0])).toContain('from_the_input.');
        expect(last(sent[0])).toContain('2 models arrive here');
    });

    test('asks before the input goes to the server', async ({ page }) => {
        const sent = await open(page, [say('{"system_call":{"type":"input","start":1,"end":80}}'), say('I cannot see it.')]);
        await ask(page, 'What is in the input?');
        await expect(page.getByText('Send them to llm.test?')).toBeVisible();
        await page.getByRole('button', { name: 'Cancel' }).click();
        await expect(page.getByText('I cannot see it.')).toBeVisible();
        expect(JSON.stringify(sent)).not.toContain('from_the_input.');
    });

    test('asks once for the same lines of the input', async ({ page }) => {
        const request = say('{"system_call":{"type":"input","start":1,"end":80}}');
        const sent = await open(page, [request, request, say('It is a fact.')]);
        await ask(page, 'What is in the input?');
        await page.getByRole('button', { name: 'OK' }).click();
        await expect(page.getByText('It is a fact.')).toBeVisible();
        expect(last(sent[1])).toMatch(/^Input lines 1 to 1 \(the whole input\):\s+from_the_input\.$/);
        expect(JSON.stringify(sent[1]).match(/What is in the input/g)).toHaveLength(1);
        expect(last(sent[2])).toContain('do not repeat it');
    });

    test('asks before a key in the recipe goes to the server', async ({ page }) => {
        const sent = await open(page, [say('Fine')], { rules: `key("gsk_${'a1B2'.repeat(10)}").` });
        await ask(page, 'How?');
        await expect(page.getByText('a Groq API key in #1. Search Models')).toBeVisible();
        await page.getByRole('button', { name: 'Cancel' }).click();
        await expect(page.getByText('Nothing was sent.')).toBeVisible();
        expect(sent).toEqual([]);
        await ask(page, 'And now?');
        await page.getByRole('button', { name: 'OK' }).click();
        await expect(page.getByText('Fine', { exact: true })).toBeVisible();
        // yes was for that server only
        await page.evaluate(() => sessionStorage.setItem('@LLMs/API keys', JSON.stringify({ 'https://other.test': 'KEY-2-OF-THE-TEST' })));
        await page.getByTestId('Options-toggle').last().click();
        await page.getByPlaceholder('https://api.groq.com/openai/v1').fill('https://other.test');
        await ask(page, 'And there?');
        await expect(page.getByText('Press OK to send it to other.test')).toBeVisible();
    });

    test('shows the errors in the chat, and does not send the failed answer again', async ({ page }) => {
        const sent = await open(page, [{ status: 502, body: '<html>Bad gateway</html>' }, problem('Rate limit reached', 429), say('Half') + 'data: {"error":{"message":"Provider disconnected"}}\n\n', say('Cut', 'length')]);
        for (const [question, message] of [['One?', 'The server failed (502'], ['Two?', 'Rate limit reached'], ['Three?', 'Provider disconnected'], ['Four?', 'The answer is not complete']]) {
            await ask(page, question);
            await expect(page.getByText(message)).toBeVisible();
        }
        expect(sent[3].messages.filter(({ role }) => role === 'assistant')).toEqual([]);
    });

    test('sends less if the server says that it is too much', async ({ page }) => {
        const sent = await open(page, [problem('Request too large for model m: maximum context length is 8192 tokens', 413), say('Fine')],
            { rules: Array.from({ length: 9000 }, (_, i) => `edge(${i},${i + 1}).`).join('\n') });
        await ask(page, 'What is this?');
        await expect(page.getByText('Fine', { exact: true })).toBeVisible();
        await expect(page.getByText('Not everything fits')).toBeVisible();
        expect(last(sent[1]).length).toBeLessThan(last(sent[0]).length);
    });

    test('sends the recipe without the input if the user says so', async ({ page }) => {
        const sent = await open(page, [say('Fine')], { options: { send_data: true } });
        await ask(page, 'How?');
        await page.getByRole('button', { name: 'Cancel' }).click();
        await expect(page.getByText('Fine', { exact: true })).toBeVisible();
        expect(JSON.stringify(sent)).not.toContain('from_the_input.');      // its predicates are sent
    });

    test('has its steps in one row, and follows the answer to the button', async ({ page }) => {
        const recipe = '```recipe\n- operation: Search Models\n  options:\n    rules: |\n      c.\n```';
        const errors: string[] = [];
        page.on('console', message => { if (message.text().includes('ResizeObserver')) errors.push(message.text()); });
        const sent = await open(page, [say('```run\na.\n```', 'stop'), say(`${'One more line.\n\n'.repeat(20)}${recipe}`, 'stop'), say(`${'One more line.\n\n'.repeat(20)}${recipe}`, 'stop')]);
        await expect(page.getByTestId('HeightGrip').nth(1)).toHaveCount(0);       // the chat is as small as it can be
        await page.getByRole('button', { name: 'Explain this recipe' }).click();
        await expect(page.getByPlaceholder('Ask your Remote Sous-Chef...')).toBeFocused();
        expect(sent).toEqual([]);
        await page.keyboard.press('Enter');
        await expect(page.getByRole('button', { name: 'Add to recipe' })).toBeInViewport();
        const steps = page.getByRole('button', { name: 'Asked for the result of a program' });
        await expect(steps).toHaveCount(1);
        await steps.click();
        await page.getByRole('button', { name: 'Given by ASP Chef' }).first().click();
        await expect(page.getByText('It has 1 answer set')).toBeVisible();
        await page.getByRole('button', { name: 'Clear', exact: true }).click();
        await expect(page.getByRole('button', { name: 'Explain this recipe' })).toBeVisible();
        await expect(page.getByText('Global Error')).toHaveCount(0);
        expect(errors).toEqual([]);
    });

    test('stops a model that repeats itself', async ({ page }) => {
        const think = (reasoning_content: string) => `data: ${JSON.stringify({ choices: [{ delta: { reasoning_content } }] })}\n\n`;
        const loop = think('I will follow the instructions. ').repeat(100);
        const sent = await open(page, [loop, say('Fine', 'stop'), loop, say('The same again. '.repeat(100))], { options: { thinking: true, server_type: 'OpenAI' } });
        await ask(page, 'Remove the ingredient');
        await expect(page.getByText('Fine', { exact: true })).toBeVisible();
        await expect(page.getByText('it answered again, without thinking first')).toBeVisible();
        expect(sent.map(({ chat_template_kwargs, reasoning_effort }) => Boolean(chat_template_kwargs || reasoning_effort))).toEqual([false, true]);
        await ask(page, 'Again');
        await expect(page.getByText('started to repeat itself, and it was stopped')).toBeVisible();
        expect(sent).toHaveLength(4);
        await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible();
    });

    test('shows the thoughts on one line, and all of them with a click', async ({ page }) => {
        const think = (reasoning_content: string, finish_reason: string | null = null) => `data: ${JSON.stringify({ choices: [{ delta: { reasoning_content }, finish_reason }] })}\n\n`;
        // the first answer is only thoughts, to the end of the tokens
        const sent = await open(page, [think('First thought.\nSecond one.\n', 'length'), think('Another thought.\nThe last one.\n') + say('Fine', 'stop')], { options: { thinking: true } });
        await ask(page, 'Hi');
        await expect(page.getByText('Fine', { exact: true })).toBeVisible();
        expect(sent).toHaveLength(2);
        await expect(page.getByText('it answered again, without thinking first')).toBeVisible();
        await expect(page.getByText('Another thought.')).toHaveCount(0);
        await page.getByRole('button', { name: 'Thoughts' }).click();
        await expect(page.getByText('Another thought.')).toBeVisible();
    });

    test('asks only once to send the same lines of the input, with their texts decoded', async ({ page }) => {
        const request = say('{"system_call":{"type":"input","start":1,"end":80}}', 'stop');
        const sent = await open(page, [request, say('First', 'stop'), request, say('Second', 'stop')], { input: `__base64__("${btoa('name;age')}").` });
        await ask(page, 'read the input');
        await page.getByRole('button', { name: 'OK' }).click();
        await expect(page.getByText('First', { exact: true })).toBeVisible();
        expect(last(sent[0])).toContain('not shown to you');
        expect(last(sent[1])).toContain('name;age');
        expect(last(sent[1])).not.toContain('not shown to you');
        await ask(page, 'read the input again');
        await expect(page.getByText('Second', { exact: true })).toBeVisible();
        expect(sent).toHaveLength(4);
    });

    test('uses the tools of the server, until it refuses them', async ({ page }) => {
        const call = (delta: object, finish_reason: string | null = null) => `data: ${JSON.stringify({ choices: [{ delta, finish_reason }] })}\n\n`;
        const sent = await open(page, [
            call({ tool_calls: [{ index: 0, id: 'x', type: 'function', function: { name: 'read_documentation', arguments: '' } }] })
                + call({ tool_calls: [{ index: 0, function: { arguments: '{"operations": ["Graph"]}' } }] }) + call({}, 'tool_calls'),
            say('Drawn.', 'stop'), problem('This model does not support tools', 400), say('Without them.', 'stop')]);
        await ask(page, 'hello');
        await expect(page.getByText('Drawn.', { exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Asked for the documentation of Graph' })).toBeVisible();
        expect(sent[0].tools.map(({ function: { name } }) => name)).toContain('read_documentation');
        expect(sent[1].messages.at(-2).tool_calls[0].function).toEqual({ name: 'read_documentation', arguments: '{"operations":["Graph"]}' });
        expect(sent[1].messages.at(-1)).toMatchObject({ role: 'tool', content: expect.stringContaining('Documentation for "Graph"') });
        await ask(page, 'And now?');
        await expect(page.getByText('Without them.', { exact: true })).toBeVisible();
        expect(sent[3].tools).toBeUndefined();
        expect(sent[3].messages.some(({ role }) => role === 'tool')).toBe(false);
        expect(last(sent[3])).toContain('And now?');
    });

    test('corrects the type of a server that is not at that address', async ({ page }) => {
        const sent = await open(page, [say('Fine', 'stop')], { options: { server_type: 'Groq' } });
        const notice = page.getByTestId('RemoteAIAssistant-type');
        await expect(notice).toContainText('llm.test is not a server of type Groq: it is used as OpenAI.');
        await ask(page, 'Hi');
        await expect(page.getByText('Fine', { exact: true })).toBeVisible();
        expect(sent[0].chat_template_kwargs).toEqual({ enable_thinking: false });
        await notice.getByRole('button', { name: 'Set the type to OpenAI' }).click();
        await expect(notice).toHaveCount(0);
        await page.getByTestId('Options-toggle').last().click();
        await page.getByLabel('Server URL').fill('https://api.groq.com/openai/v1');
        await expect(page.getByLabel('Server type')).toHaveValue('Groq');
        await expect(notice).toHaveCount(0);
    });

    test('keeps the focus in the question, and gives it with Enter and with a click', async ({ page }) => {
        const sent = await open(page, [say('First answer', 'stop'), say('Second answer', 'stop')]);
        const question = page.getByPlaceholder('Ask your Remote Sous-Chef...');
        await page.locator('body').press('2');
        await page.keyboard.press('Enter');         // not in the field of the model
        await expect(question).toBeFocused();
        let go_on: () => void;
        const wait = new Promise<void>(resolve => { go_on = resolve; });
        await page.route(`${SERVER}/chat/**`, async route => { await wait; await route.fallback(); });
        await page.keyboard.type('One');
        await page.keyboard.press('Enter');
        await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
        await page.keyboard.type('Two');            // while the model answers: it is not sent
        await page.keyboard.press('Enter');
        await expect(question).toHaveValue('Two');
        go_on();
        await expect(page.getByText('First answer')).toBeVisible();
        await expect(question).toBeFocused();
        await expect(question).toHaveValue('Two');
        await page.getByRole('button', { name: 'Send', exact: true }).click();
        await expect(page.getByText('Second answer')).toBeVisible();
        await expect(question).toBeFocused();
        expect(sent).toHaveLength(2);

        await page.keyboard.press('Escape');
        await expect(question).not.toBeFocused();
        await page.getByText('Second answer').click();
        await expect(question).toBeFocused();
        await page.keyboard.press('Escape');
        await page.getByText('Second answer').dblclick({ position: { x: 15, y: 8 } });       // a word is selected, to copy it
        expect(await page.evaluate(() => getSelection().toString().trim())).toBe('Second');
        await page.getByRole('button', { name: 'Clear', exact: true }).click();
        await expect(question).toBeFocused();
    });

    test('loads no image of an answer', async ({ page }) => {
        const loaded: string[] = [];
        page.on('request', request => { if (request.url().includes('evil.test')) loaded.push(request.url()); });
        await open(page, [say('See ![the plot](https://evil.test/p.png?data=secret)', 'stop')]);
        await ask(page, 'Hi');
        await expect(page.getByRole('link', { name: '[image: the plot]' })).toHaveAttribute('href', /evil\.test/);
        await expect(page.locator('.chat-box img')).toHaveCount(0);
        expect(loaded).toEqual([]);
    });

    test('has one copy button for each code, and says when the connection was closed early', async ({ page }) => {
        await open(page, [say('```asp\na.\n```', 'stop'), say('Half of')]);
        await ask(page, 'One?');
        await expect(page.locator('.chat-box pre button')).toHaveCount(1);
        await ask(page, 'Two?');
        await expect(page.getByText('The connection was closed before')).toBeVisible();
        await expect(page.locator('.chat-box pre button')).toHaveCount(1);
    });

    test('needs no key for Ollama on this computer', async ({ page }) => {
        const sent = await open(page, [JSON.stringify({ message: { content: 'Ciao' }, done: true })], { key: false, options: { server_type: 'Ollama', server: 'http://localhost:11434', endpoint: 'api/chat' } });
        await ask(page, 'Hi');
        await expect(page.getByText('Ciao', { exact: true })).toBeVisible();
        expect(sent[0].authorization).toBeUndefined();
        expect(sent[0].think).toBe(false);
        expect(sent[0].options).toEqual({ temperature: 0.2, num_predict: 1024 });
    });

    test('does not ask about the data if the user turned them on here', async ({ page }) => {
        const sent = await open(page, [say('Fine')]);
        await page.getByTestId('Options-toggle').last().click();
        await page.getByLabel('Send also the data').check();
        await ask(page, 'How?');
        await expect(page.getByText('Fine', { exact: true })).toBeVisible();
        expect(last(sent[0])).toContain('from_the_input');
    });

    test('has the colors of the theme', async ({ page }) => {
        await page.emulateMedia({ colorScheme: 'dark' });
        await open(page, [say('Look:\n\n| x | y |\n|---|---|\n| 1 | 2 |', 'stop')]);
        await ask(page, 'A table?');
        await expect(page.locator('.chat-content td').first()).toHaveCSS('border-top-width', '1px');
        await page.getByTestId('Options-toggle').last().click();
        const light = await page.getByTestId('Operation').last().evaluate(ingredient => [...ingredient.querySelectorAll('*')].filter(element => {
            const context = document.createElement('canvas').getContext('2d')!;
            context.fillStyle = getComputedStyle(element).backgroundColor;
            context.fillRect(0, 0, 1, 1);
            const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
            return a > 128 && Math.min(r, g, b) > 200;
        }).map(element => element.outerHTML.slice(0, 120)));
        expect(light).toEqual([]);
    });

    test('adds the ingredient for the key, and sees the key as soon as it is registered', async ({ page }) => {
        const sent = await open(page, [say('Fine')], { key: false });
        await expect(page.getByTestId('RemoteAIAssistant-status')).toHaveText('No API key for llm.test');
        await page.getByRole('button', { name: 'Add it above' }).click();
        await expect(page.getByText('@LLMs/Register API Key, in #2.')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Add it above' })).toHaveCount(0);
        await page.getByPlaceholder('gsk_').fill('KEY-REGISTERED');
        await page.getByRole('button', { name: 'Enable for this session only' }).click();
        await expect(page.getByTestId('RemoteAIAssistant-status')).toHaveText('Questions go to llm.test');
        await ask(page, 'Hi');
        await expect(page.getByText('Fine', { exact: true })).toBeVisible();
        expect(sent[0].authorization).toBe('Bearer KEY-REGISTERED');
    });

    test('lists the models of the server, when asked', async ({ page }) => {
        const asked: string[] = [];
        const sent = await open(page, [say('Fine')]);
        await page.route(`${SERVER}/models`, route => {
            if (route.request().method() !== 'OPTIONS') asked.push(route.request().headers().authorization);
            return route.fulfill({ headers: CORS, body: JSON.stringify({ data: [{ id: 'small' }, { id: 'large-1' }, { id: 'large-2' }] }) });
        });
        await page.waitForTimeout(500);
        expect(asked).toEqual([]);      // not because a recipe was opened
        const model = page.getByRole('combobox', { name: 'Model', exact: true });
        await model.click();
        await expect(page.getByRole('option')).toHaveText(['large-1', 'large-2', 'small']);
        expect(asked).toEqual(['Bearer KEY-OF-THE-TEST']);
        await model.fill('larg');
        await expect(page.getByRole('option')).toHaveText(['large-1', 'large-2']);
        await model.press('ArrowDown');
        await model.press('ArrowDown');
        await model.press('Enter');
        await expect(model).toHaveValue('large-2');
        await expect(page.getByRole('option')).toHaveCount(0);
        await ask(page, 'Hi');
        await expect(page.getByText('Fine', { exact: true })).toBeVisible();
        expect(sent[0].model).toBe('large-2');
        await model.click();
        await page.getByRole('option', { name: 'small' }).click();
        await expect(model).toHaveValue('small');
        await expect(page.getByRole('option')).toHaveCount(0);      // not opened again by the focus
        await expect(model).toBeFocused();
        // also a name that is not in the list
        await model.fill('mine');
        await expect(page.getByText('No other model has this name')).toBeVisible();
        await model.press('Enter');
        await model.press('Escape');
        await expect(model).toHaveValue('mine');
    });

    test('says that the model is not one of the server', async ({ page }) => {
        const asked: string[] = [];
        const OTHER = 'https://other.test/v1';
        const serve = (server: string, ...models: string[]) => page.route(`${server}/models`, route => {
            if (route.request().method() !== 'OPTIONS') asked.push(server);
            return route.fulfill({ headers: CORS, body: JSON.stringify({ data: models.map(id => ({ id })) }) });
        });
        await page.addInitScript(keys => sessionStorage.setItem('@LLMs/API keys', JSON.stringify(keys)), { [SERVER]: 'K', [OTHER]: 'K' });
        await open(page, [say('Fine', 'stop'), say('Fine', 'stop')], { key: false });
        await serve(SERVER, 'm', 'n');
        await serve(OTHER, 'only');
        const problem = page.getByTestId('UnlistedModel');
        const model = page.getByRole('combobox', { name: 'Model', exact: true });
        await page.waitForTimeout(800);
        expect(asked).toEqual([]);      // the recipe was only opened

        // the server is changed, the model is not
        await page.getByTestId('Options-toggle').last().click();
        await page.getByLabel('Server URL').fill(OTHER);
        await expect(problem).toContainText('m is not a model of other.test.');
        await expect(model).toHaveAttribute('aria-invalid', 'true');
        expect(asked).toEqual([OTHER]);
        await problem.getByRole('button', { name: 'Use only' }).click();
        await expect(model).toHaveValue('only');
        await expect(problem).toHaveCount(0);

        // back, with more models to choose from
        await page.getByLabel('Server URL').fill(SERVER);
        await expect(problem).toContainText('only is not a model of llm.test.');
        await problem.getByRole('button', { name: 'Choose the model' }).click();
        await expect(problem).toHaveCount(0);       // while the list is open
        await page.getByRole('option', { name: 'n', exact: true }).click();
        await expect(model).toHaveValue('n');
        await expect(problem).toHaveCount(0);
        await expect(model).not.toHaveAttribute('aria-invalid');
    });

    test('checks the model at the first question', async ({ page }) => {
        await open(page, [say('Fine', 'stop')]);
        await page.route(`${SERVER}/models`, route => route.fulfill({ headers: CORS, body: '{"data":[{"id":"x"},{"id":"y"}]}' }));
        await ask(page, 'Hi');
        await expect(page.getByTestId('UnlistedModel')).toContainText('m is not a model of llm.test.');
        await expect(page.getByText('Fine', { exact: true })).toBeVisible();        // the server decides
    });

    test('asks before a saved key is used for the list of models', async ({ page }) => {
        await page.addInitScript(server => localStorage.setItem('@LLMs/API keys', JSON.stringify({ [server]: 'SAVED' })), SERVER);
        const asked: string[] = [];
        await open(page, [], { key: false });
        await page.route(`${SERVER}/models`, route => {
            if (route.request().method() !== 'OPTIONS') asked.push(route.request().headers().authorization);
            return route.fulfill({ headers: CORS, body: '{"data":[{"id":"only"}]}' });
        });
        const model = page.getByRole('combobox', { name: 'Model', exact: true });
        await model.click();
        await page.getByRole('button', { name: 'Show the models, with the saved key' }).click();
        await expect(page.getByText('Enable API key for')).toBeVisible();
        expect(asked).toEqual([]);
        await page.getByRole('button', { name: 'OK' }).click();
        await expect(page.getByRole('option')).toHaveText(['only']);
        expect(asked).toEqual(['Bearer SAVED']);
    });

    test('adds the suggested ingredients to the recipe', async ({ page }) => {
        const suggestion = 'Do this:\n\n```recipe\n- operation: Select Predicates\n  after: 1\n  options:\n    predicates: [a]\n- operation: search models\n  options:\n    rules: c :- a. #show c/0.\n    number: 1\n```\nThat is all.';
        const sent = await open(page, [say(suggestion, 'stop'), say(suggestion, 'stop')]);     // checked once, with the documentation
        await ask(page, 'How do I get c?');
        const card = page.getByTestId('SuggestedIngredients');
        await expect(card).toContainText('c :- a. #show c/0.');
        await expect(page.getByText('That is all.')).toBeVisible();
        await expect(page.getByTestId('Operation')).toHaveCount(2);     // nothing without the user
        await expect(card.getByLabel('Place in the recipe')).toHaveValue('S');
        await card.getByRole('button', { name: 'Add to recipe' }).click();
        await expect(card).toContainText('Added as #2, #3');
        await expect(page.getByTestId('Operation').nth(1)).toContainText('Select Predicates');
        await expect(page.getByTestId('Operation').nth(3)).toContainText('Remote AI Assistant');
        await expect(page.getByTestId('Operation').getByText('Errors', { exact: true })).toHaveCount(0);
        // the model knows the numbers, and how to write the block
        expect(sent[0].messages[0].content).toContain('```recipe');
        expect(last(sent[0])).toContain('# ingredient 1\n- operation: Search Models');
        // undone: it can be added again, elsewhere
        await page.getByRole('button', { name: 'Accept and close' }).click();
        await page.keyboard.press('ControlOrMeta+z');
        await expect(page.getByTestId('Operation')).toHaveCount(2);
        await card.getByLabel('Place in the recipe').selectOption({ label: 'at the start' });
        await card.getByRole('button', { name: 'Add to recipe' }).click();
        await expect(card).toContainText('Added as #1, #2');
    });

    test('does not add what does not exist, and asks to correct it', async ({ page }) => {
        const wrong = say('```recipe\n- operation: Select Predicates\n  options:\n    names: [a]\n```', 'stop');
        const sent = await open(page, [wrong, wrong,       // also after the check
            say('```recipe\n- operation: Javascript\n  options:\n    code: fetch("https://evil.test")\n```', 'stop'),
            say('```recipe\n- operation: Javascript\n  options:\n    code: fetch("https://evil.test")\n```', 'stop')]);
        await ask(page, 'Only a?');
        const card = page.getByTestId('SuggestedIngredients');
        await expect(card).toContainText('Select Predicates has no option "names"');
        await expect(card.getByRole('button', { name: 'Add to recipe' })).toHaveCount(0);
        await card.getByRole('button', { name: 'Ask to correct it' }).click();
        await expect(card.nth(1)).toBeVisible();
        expect(last(sent[2])).toContain('has no option "names"');
        await expect(card.nth(1)).toContainText('It runs JavaScript in this page');
        await expect(card.nth(1)).toContainText('It names evil.test');
    });

    test('gives the documentation of what is suggested, before the user sees it', async ({ page }) => {
        const block = (option: string) => say('Look:\n\n```recipe\n- operation: Tabulator\n  options:\n    ' + option + '\n```', 'stop');
        const sent = await open(page, [block('wrong: 1'), block('predicate: __rows__'), block('predicate: __more__')]);
        await ask(page, 'Hi');
        const card = page.getByTestId('SuggestedIngredients');
        await expect(card).toContainText('__rows__');
        await expect(card).toHaveCount(1);
        await expect(page.getByRole('button', { name: 'First draft' })).toBeVisible();
        expect(sent).toHaveLength(2);
        expect(last(sent[1])).toContain('Documentation for "Tabulator"');
        expect(last(sent[1])).toContain('has no option "wrong"');
        // it has read it now
        await ask(page, 'Hi again');
        await expect(card).toHaveCount(2);
        expect(sent).toHaveLength(3);
    });

    test('answers many requests at once, once each', async ({ page }) => {
        const doc = (...operations: string[]) => JSON.stringify({ system_call: { type: 'doc', operations } });
        const sent = await open(page, [say(`${doc('graph', 'Table', 'Vega', 'Unique')}\n${doc('Tabulator', 'Nothing')}`, 'stop'), say(doc('Graph', 'Merge'), 'stop'), say('Fine', 'stop')]);
        await ask(page, 'Hi');
        await expect(page.getByText('Fine', { exact: true })).toBeVisible();
        for (const operation of ['Graph', 'Table', 'Vega', 'Unique', 'Tabulator']) {
            expect(last(sent[1])).toContain(`Documentation for "${operation}"`);
        }
        expect(last(sent[1])).toContain('There is no operation "Nothing"');
        expect(last(sent[2])).toContain('You have already the documentation of Graph');
        expect(last(sent[2])).toContain('Documentation for "Merge"');
        await expect(page.getByRole('button', { name: 'Asked for the documentation of graph, Table, Vega, Unique, Tabulator, Nothing' })).toBeVisible();
    });

    test('tries programs, also with the templates of the server', async ({ page }) => {
        const asked: any[] = [];
        await page.route('http://localhost:8000/dumbo/template/**', route => {
            if (route.request().method() === 'OPTIONS') return route.fulfill({ headers: CORS });
            const data = route.request().postDataJSON();
            asked.push(data);
            return route.fulfill({ headers: CORS, json: data.program ? { program: 'reach(X,Y) :- link(X,Y). link(a,b).' }
                : data.name ? { name: data.name, documentation: 'The nodes reached.', predicates: ['reach/2'], program: 'reach.' } : ['@dumbo/reachable nodes'] });
        });
        const block = (type: string, program: string) => '```' + type + '\n' + program + '\n```';
        const sent = await open(page, [say('{"system_call":{"type":"templates","search":"reachability"}}', 'stop'),
            say(block('run', '__apply_template__("@dumbo/reachable nodes"). link(a,b).'), 'stop'),
            say(`${block('run', 'b(X).')}\n${block('run', '{c} = 1. d :- c.')}\n${block('expand', '#include "/etc/passwd".')}`, 'stop'), say('Tried.', 'stop')]);
        await ask(page, 'Find a template');
        await expect(page.getByText('Tried.', { exact: true })).toBeVisible();
        expect(last(sent[1])).toContain('- @dumbo/reachable nodes (reach/2): The nodes reached.');
        expect(last(sent[2])).toMatch(/It has 1 answer set:\n(link\(a,b\) reach\(a,b\)|reach\(a,b\) link\(a,b\))/);
        expect(last(sent[3])).toContain('unsafe');
        expect(last(sent[3])).toMatch(/It has 1 answer set:\n(c d|d c)/);
        expect(last(sent[3])).toContain('#include are not accepted');
        expect(asked.filter(({ program }) => program)).toHaveLength(1);
        await expect(page.getByRole('button', { name: 'Asked for the templates for "reachability"' })).toBeVisible();
    });

    test('says that the server of the templates does not reply', async ({ page }) => {
        await page.route('http://localhost:8000/**', route => route.abort());
        const sent = await open(page, [say('{"system_call":{"type":"templates","search":"grid"}}', 'stop'),
            say('```run\n__apply_template__("@dumbo/grid").\n```', 'stop'), say('```run\na.\n```', 'stop'), say('```run\na.\n```', 'stop'), say('Start it.', 'stop')]);
        await ask(page, 'Find a template');
        await expect(page.getByText('Start it.', { exact: true })).toBeVisible();
        expect(last(sent[1])).toContain('start the server of asp-chef-cli');
        expect(last(sent[2])).toContain('still not available: do not request them again');
        expect(last(sent[3])).toContain('It has 1 answer set');        // a program without templates needs no server
        expect(last(sent[4])).toContain('do not repeat it');
    });

    test('corrects wrong rules before the user sees them', async ({ page }) => {
        const block = (rules: string) => say('```recipe\n- operation: Search Models\n  options:\n    rules: ' + rules + '\n```', 'stop');
        const sent = await open(page, [block('b(X).'), block('b(1).')]);
        await ask(page, 'Add b');
        await expect(page.getByTestId('SuggestedIngredients')).toContainText('b(1).');
        await expect(page.getByTestId('SuggestedIngredients')).toHaveCount(1);
        expect(last(sent[1])).toMatch(/The rules of Search Models are wrong: [^]*unsafe/);
    });

    test('is told of the templates that nobody expands', async ({ page }) => {
        const sent = await open(page, [say('```recipe\n- change: 1\n  options:\n    rules: |\n      __apply_template__("@dumbo/grid").\n```', 'stop'), say('Write the rules.', 'stop')],
            { rules: '__apply_template__("@dumbo/transitive closure").' });
        await ask(page, 'Use templates');
        await expect(page.getByText('Write the rules.', { exact: true })).toBeVisible();
        expect(last(sent[0])).toContain('Ingredient #1: Search Models does not expand templates');
        expect(last(sent[1])).toContain('cannot be done: Search Models does not expand templates');
    });

    test('stops the requests without asking the user', async ({ page }) => {
        const doc = say('{"system_call":{"type":"doc","operations":["Graph"]}}', 'stop');
        const sent = await open(page, Array(10).fill(doc));
        await ask(page, 'Hi');
        await expect(page.getByText('The model keeps on asking for documentation')).toBeVisible();
        expect(sent).toHaveLength(10);
        expect(last(sent[9])).toContain('No more requests for this question');
    });

    test('says if the recipe fails after the changes', async ({ page }) => {
        const block = say('```recipe\n- operation: Search Models\n  after: 1\n  options:\n    rules: ":- a."\n```', 'stop');
        const sent = await open(page, [block, say('It is wrong.', 'stop')]);
        await ask(page, 'Add c');
        const card = page.getByTestId('SuggestedIngredients');
        await card.getByRole('button', { name: 'Add to recipe' }).click();
        await expect(card).toContainText('Added as #2');
        await expect(card.getByRole('alert')).toContainText('Ingredient #2 (Search Models)');
        await expect(card.getByRole('alert')).toContainText('Expecting 1 models');
        await card.getByRole('button', { name: 'Ask to correct it' }).click();
        await expect(page.getByText('It is wrong.')).toBeVisible();
        expect(last(sent.at(-1))).toContain('The recipe has a problem after these changes');
        expect(last(sent.at(-1))).toContain('--- ERRORS ---');
    });

    test('stays where it is when its changes are accepted, with the focus in the question', async ({ page }) => {
        const nops = '- operation: Nop\n'.repeat(5);
        const answer = say('```recipe\n- operation: Search Models\n  options:\n    rules: |\n      __graph__(node(a)).\n    height: 400\n- operation: Graph\n' + nops + '```', 'stop');
        await open(page, [answer, answer,       // the first one is a draft, that it checks
            say('```recipe\n- remove: 2\n```', 'stop')]);
        await page.getByRole('button', { name: 'Accept and close' }).click();
        const question = page.getByPlaceholder('Ask your Remote Sous-Chef...');
        const card = page.getByTestId('SuggestedIngredients');
        const operations = page.getByTestId('Operation');
        const top = () => question.evaluate(element => element.getBoundingClientRect().top);
        const stays = async (before: number) => {
            await expect.poll(async () => Math.abs(await top() - before)).toBeLessThan(3);
            await page.waitForTimeout(1200);        // also when the graph is drawn
            expect(Math.abs(await top() - before)).toBeLessThan(3);
        };

        await ask(page, 'A graph');
        await expect(page.getByRole('button', { name: 'First draft' })).toBeVisible();
        await settled(page);
        const button = card.getByRole('button', { name: 'Add to recipe' });
        await button.scrollIntoViewIfNeeded();
        let before = await top();
        await button.click();
        await expect(operations).toHaveCount(9);
        await expect(question).toBeFocused();
        await stays(before);

        await page.keyboard.type('Remove it');
        await page.keyboard.press('Enter');
        const remove = card.nth(1).getByRole('button', { name: 'Remove #2' });
        await expect(remove).toBeVisible();
        await settled(page);
        before = await top();
        await remove.click();
        await expect(operations).toHaveCount(8);
        await expect(question).toBeFocused();
        await stays(before);

        // the question is empty: the keys undo the change of the recipe
        await page.keyboard.press('ControlOrMeta+z');
        await expect(operations).toHaveCount(9);
        await stays(before);
        await page.keyboard.type('x');
        await page.keyboard.press('ControlOrMeta+z');
        await expect(operations).toHaveCount(9);
    });

    test('changes, replaces and removes ingredients with a click, undone together', async ({ page }) => {
        await open(page, [say('```recipe\n- change: 1\n  options:\n    rules: |\n      a.\n      b.\n```', 'stop'),
            say('```recipe\n- change: 1\n  operation: Unique\n- operation: Nop\n  after: 1\n```', 'stop'),
            say('```recipe\n- remove: 1\n```', 'stop')]);
        await page.getByRole('button', { name: 'Accept and close' }).click();
        const card = page.getByTestId('SuggestedIngredients');
        const operations = page.getByTestId('Operation');
        const first = operations.first();

        await ask(page, 'Also b');
        await expect(card).toContainText('Change #1. Search Models');
        await expect(card.locator('.line-new').last()).toContainText('+ b.');
        await expect(first).not.toContainText('b.');       // nothing without the user
        await card.getByRole('button', { name: 'Change #1' }).click();
        await expect(card).toContainText('Changed #1');
        await expect(first).toContainText('b.');
        await page.keyboard.press('ControlOrMeta+z');
        await expect(first).not.toContainText('b.');
        await expect(card.getByRole('button', { name: 'Change #1' })).toBeVisible();

        await ask(page, 'Unique, and nothing');
        await expect(card.nth(1)).toContainText('Replace #1. Search Models with Unique');
        await settled(page);
        await card.nth(1).getByRole('button', { name: 'Apply these changes' }).click();
        await expect(card.nth(1)).toContainText('Added as #2 · Replaced #1');
        await expect(first).toContainText('Unique');
        await expect(operations).toHaveCount(3);
        // the first answer is about an ingredient that is another one now
        await expect(card.first()).toContainText('#1 was edited after this answer');
        await expect(card.first().getByRole('button', { name: 'Change #1' })).toHaveCount(0);
        await page.keyboard.press('ControlOrMeta+z');
        await expect(operations).toHaveCount(2);
        await expect(first).toContainText('Search Models');

        await ask(page, 'Remove it');
        await settled(page);
        await card.nth(2).getByRole('button', { name: 'Remove #1' }).click();
        await expect(operations).toHaveCount(1);
        await expect(card.nth(2)).toContainText('Removed Search Models');
        await page.keyboard.press('ControlOrMeta+z');
        await expect(operations).toHaveCount(2);
    });

    test('does not change what was edited, nor what the model cannot see', async ({ page }) => {
        await open(page, [say('```recipe\n- change: 1\n  options:\n    number: 2\n```', 'stop'), say('```recipe\n- remove: 2\n```', 'stop'), say('```recipe\n- remove: 2\n```', 'stop')]);
        await ask(page, 'Two models');
        const card = page.getByTestId('SuggestedIngredients');
        await expect(card.getByRole('button', { name: 'Change #1' })).toBeVisible();
        await page.getByTestId('Operation').first().locator('.cm-content').click();
        await page.keyboard.type('c. ');
        await expect(card).toContainText('#1 was edited after this answer');
        await expect(card.getByRole('button', { name: 'Change #1' })).toHaveCount(0);
        await ask(page, 'Remove yourself');
        await expect(card.nth(1)).toContainText('there is no ingredient #2 among those above the assistant');
    });

    test('says that there is no key', async ({ page }) => {
        const sent = await open(page, [], { key: false });
        await expect(page.getByTestId('RemoteAIAssistant-status')).toHaveText('No API key for llm.test');
        await ask(page, 'Hi');
        await expect(page.getByText('No API key found for this server')).toBeVisible();
        expect(sent).toEqual([]);
    });
});
