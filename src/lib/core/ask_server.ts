/*
 * Requests of operations to a server that replies with JSON (the one of asp-chef-cli, or one of the user), with errors
 * that say what to do.
 */
import type { OperationContext } from '$lib/core/operation';

/** Send `data` to the server and give its reply; an `error` in the reply is thrown, as the endpoints of asp-chef-cli report it. */
export async function ask_server(context: Pick<OperationContext, 'fetch'>, url: string, data: unknown, init: RequestInit = {}) {
    let response: Response;
    try {
        response = await context.fetch(url, {
            method: 'POST',
            mode: 'cors',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
            ...init,
        });
    } catch (error) {
        // browsers do not tell the reason (server off, permission denied, CORS)
        throw new Error(`Cannot reach the server ${url} (${error instanceof Error ? error.message : error}). Is it running? ` +
            'If it is on this computer, the browser asks for the permission to access it: allow it in the settings of this site.', { cause: error });
    }
    let reply;
    try {
        reply = await response.json();
    } catch (error) {
        throw new Error(`The server ${url} did not reply with JSON (status ${response.status})`, { cause: error });
    }
    if (reply?.error) {
        throw new Error(typeof reply.error === 'string' ? reply.error : JSON.stringify(reply.error));
    }
    return reply;
}
