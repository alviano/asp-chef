import { answer } from './prolog';

onmessage = async ({ data: { program, query } }) => {
    try {
        postMessage({ answers: await answer(program, query) });
    } catch (error) {
        postMessage({ error: String(error?.message ?? error) });
    }
};
