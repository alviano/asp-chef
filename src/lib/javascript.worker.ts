const AsyncFunction = Object.getPrototypeOf(async function(){ /* empty */ }).constructor;

onmessage = async (event) => {
    try {
        const res = await (new AsyncFunction("input", "options", event.data.code)(event.data.input, event.data.options));
        postMessage({ res });   // fails if the result cannot be sent (e.g., it contains functions)
    } catch(error) {
        postMessage({ res: [], err: String(error) || 'Error' });
    }
};

export {};