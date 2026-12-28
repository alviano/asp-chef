// The errors of web-llm, in words for the user. Those of the service worker arrive as text, the others as Error.

export function error_text(error: unknown): string {
    if (typeof error === 'string') {
        return error;
    }
    const {name, message} = (error ?? {}) as {name?: string, message?: string};
    return message ? (name && name !== 'Error' ? `${name}: ${message}` : message) : String(error);
}

export interface ModelError {
    message: string;
    /** The model is not in memory any more: it must be loaded again. */
    lost?: boolean;
    /** The prompt does not fit in the context of the model. */
    too_long?: boolean;
    /** The computer cannot run this version of the model, but can run the one with 32-bit numbers. */
    needs_f32?: boolean;
}

export function explain(error: unknown): ModelError {
    const text = error_text(error);
    if (/ContextWindowSizeExceeded|exceed context window/i.test(text)) {
        return {too_long: true, message: 'The question and what goes with it do not fit in the memory of the model. '
            + 'Clear the chat, raise “Context size” in the settings and load the model again, or send fewer ingredients.'};
    }
    if (/shader-?f16/i.test(text)) {
        return {needs_f32: true, message: 'This computer cannot run this version of the model (it needs 16-bit numbers on the GPU). '
            + 'Choose the version with q4f32 in its name.'};
    }
    if (/compatible GPU|WebGPU.*(not (available|supported|found)|environment)|Cannot find WebGPU|WebGPUNot/i.test(text)) {
        return {message: NO_GPU};
    }
    if (/device (was |is )?lost|DeviceLost|already been disposed|external Instance|ModelNotLoaded|not loaded|no active service worker/i.test(text)) {
        return {lost: true, message: 'The model was closed, usually because the GPU ran out of memory or was reset. '
            + 'Load it again; if it happens often, choose a smaller model or lower “Context size” in the settings.'};
    }
    if (/ModelNotFound|Cannot find model record/i.test(text)) {
        return {message: 'There is no model with this name: choose one from the list.'};
    }
    if (/Failed to fetch|NetworkError|network error|ERR_INTERNET/i.test(text)) {
        return {message: 'The model could not be downloaded: check the connection and try again. What was already downloaded is kept.'};
    }
    if (/QuotaExceeded|quota/i.test(text)) {
        return {message: 'There is not enough space for the model in the storage of the browser.'};
    }
    return {message: text};
}

export const NO_GPU = 'This browser cannot use the GPU of this computer (WebGPU), which the assistant needs. '
    + 'Try a recent Chrome or Edge, and check that graphics acceleration is on in the settings of the browser.';

/** The version of a model for GPUs without 16-bit numbers, if there is one. */
export function f32_version(model: string, available: string[]): string | undefined {
    const twin = model.replace('f16', 'f32');
    return twin !== model && available.includes(twin) ? twin : undefined;
}
