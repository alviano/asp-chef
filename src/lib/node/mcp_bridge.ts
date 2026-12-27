/*
 * The connection between the MCP server (mcp.ts) and the page of ASP Chef with the ingredient @LLMs/MCP AI Assistant:
 * commands go to the page as server-sent events (GET /events), and the page posts its recipe (/sync) and its
 * documentation (/docs). The protocol is documented in static/doc/@LLMs/MCPAIAssistant.md.
 * No imports from the app: tests use it with a real page.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

export const DEFAULT_PORT = 8100;
const MAX_BODY = 64 * 1024 * 1024;

/** What the page posts to /sync. */
export interface PageState {
    recipe: { id: string, operation: string, options: Record<string, unknown> }[];
    input: string;
    /** Missing in version 1 of the app. */
    encode_input?: boolean;
    /** The ingredients before the context, which are not in `recipe`. Missing in version 1 of the app. */
    context_start?: number;
    /** Where the assistant is in `recipe`. */
    connector_index: number;
    errors?: string[];
    /** The commands executed since the last message. Missing in version 1 of the app: any message is a result. */
    results?: { request_id: string, refused?: string }[];
    /** The recipe is still running: its errors are not known yet. */
    running?: boolean;
}

export interface CommandResult {
    state: PageState;
    /** Why the page did not execute the command. */
    refused?: string;
}

/** Pages that can connect: other sites could read the recipe, or write one for the language model to read. */
export function is_allowed_origin(origin: string | undefined, others: string[] = []): boolean {
    if (origin === undefined) return false;
    if (origin === 'https://asp-chef.alviano.net' || others.includes(origin)) return true;
    try {
        const { protocol, hostname } = new URL(origin);
        return ['http:', 'https:'].includes(protocol) && ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
    } catch {
        return false;       // e.g., "null", of a sandboxed page
    }
}

interface Pending {
    request_id: string;
    resolve: (result: CommandResult) => void;
    reject: (error: Error) => void;
    timer: ReturnType<typeof setTimeout>;
}

export class Bridge {
    /** The last recipe received, while a page is connected. */
    state: PageState | undefined;
    /** The documentation of the operations, from the page. */
    docs: Record<string, string> = {};

    private server: Server | undefined;
    private page: ServerResponse | undefined;
    private pending: Pending | undefined;
    private queue: Promise<unknown> = Promise.resolve();
    private commands = 0;
    private readonly heartbeat: ReturnType<typeof setInterval>;

    constructor(private readonly options: { port?: number, allowed_origins?: string[], wait_ms?: number } = {}) {
        this.heartbeat = setInterval(() => this.page?.write(': heartbeat\n\n'), 15000);
        this.heartbeat.unref();
    }

    get port(): number {
        const address = this.server?.address();
        return typeof address === 'object' && address ? address.port : this.options.port ?? DEFAULT_PORT;
    }

    /** Listen for the page, if not done yet: the port can be taken by the server of another assistant, and free later. */
    async listen(): Promise<void> {
        if (this.server) return;
        const server = createServer((request, response) => {
            this.answer(request, response).catch(error => {
                if (!response.headersSent) response.writeHead(error instanceof RangeError ? 413 : 400);
                response.end();
            });
        });
        this.server = server;
        try {
            await new Promise<void>((done, failed) => {
                server.once('error', failed);
                server.listen(this.options.port ?? DEFAULT_PORT, '127.0.0.1', () => { server.off('error', failed); done(); });
            });
        } catch (error) {
            this.server = undefined;
            throw (error as NodeJS.ErrnoException).code === 'EADDRINUSE' ?
                new Error(`Port ${this.port} is used by another program, maybe the server of another assistant: stop it, or start ` +
                    'this one with --port and give the same port in the Server URL of the ingredient @LLMs/MCP AI Assistant') : error;
        }
    }

    close() {
        clearInterval(this.heartbeat);
        this.server?.close();
        this.server?.closeAllConnections();
        this.server = undefined;
    }

    private async answer(request: IncomingMessage, response: ServerResponse) {
        const origin = request.headers.origin;
        if (!is_allowed_origin(origin, this.options.allowed_origins)) {
            response.writeHead(403).end();
            return;
        }
        response.setHeader('Access-Control-Allow-Origin', origin as string);
        response.setHeader('Vary', 'Origin');
        if (request.method === 'OPTIONS') {
            response.writeHead(204, {
                'Access-Control-Allow-Methods': 'GET, POST',
                'Access-Control-Allow-Headers': 'Content-Type',
                'Access-Control-Allow-Private-Network': 'true',
            }).end();
            return;
        }
        const { pathname } = new URL(request.url ?? '/', 'http://localhost');
        if (request.method === 'GET' && pathname === '/events') {
            this.connect(response);
        } else if (request.method === 'POST' && pathname === '/sync') {
            const state = check_state(await body_of(request));
            if (this.page) this.synchronized(state);
            response.writeHead(this.page ? 200 : 409).end();
        } else if (request.method === 'POST' && pathname === '/docs') {
            const { docs } = await body_of(request) as { docs?: Record<string, string> };
            this.docs = Object.fromEntries(Object.entries(docs ?? {}).filter(([, doc]) => typeof doc === 'string'));
            response.writeHead(200).end();
        } else {
            response.writeHead(404).end();
        }
    }

    /** One page at a time: the last one, which the user has just connected. */
    private connect(response: ServerResponse) {
        this.page?.end('event: replaced\ndata: {}\n\n');
        this.disconnected('another page of ASP Chef connected');
        this.page = response;
        response.on('close', () => {
            if (this.page === response) {
                this.disconnected('the page of ASP Chef disconnected');
            }
        });
        response.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' }).write(': connected\n\n');
    }

    private disconnected(why: string) {
        this.page = undefined;
        this.state = undefined;
        this.docs = {};
        this.settle(pending => pending.reject(new Error(why)));
    }

    private settle(how: (pending: Pending) => void) {
        const pending = this.pending;
        this.pending = undefined;
        if (pending) {
            clearTimeout(pending.timer);
            how(pending);
        }
    }

    private synchronized(state: PageState) {
        this.state = state;
        const result = state.results?.find(({ request_id }) => request_id === this.pending?.request_id);
        if (result || state.results === undefined) {
            this.settle(pending => pending.resolve({ state, refused: result?.refused }));
        }
    }

    /** Send a command to the page, after the end of the previous one, and wait for its result. */
    send(command: { action: string, [argument: string]: unknown }): Promise<CommandResult> {
        const result = this.queue.then(() => new Promise<CommandResult>((resolve, reject) => {
            if (!this.page) {
                reject(new Error(NOT_CONNECTED(this.port)));
                return;
            }
            const wait_ms = this.options.wait_ms ?? 20000;     // how long the page waits for the end of the recipe
            const request_id = `${++this.commands}`;
            const timer = setTimeout(() => this.settle(pending => pending.reject(new Error(
                'The page of ASP Chef did not answer: maybe it is asking something to the user, or its tab is suspended. ' +
                'The command may have been executed: check with get_recipe'))), wait_ms + 5000);
            this.pending = { request_id, resolve, reject, timer };
            this.page.write(`event: command\ndata: ${JSON.stringify({ ...command, request_id, wait_ms })}\n\n`);
        }));
        this.queue = result.catch(() => undefined);
        return result;
    }
}

export const NOT_CONNECTED = (port: number) => 'No page of ASP Chef is connected. Ask the user to open https://asp-chef.alviano.net, ' +
    'add the ingredient "@LLMs/MCP AI Assistant" at the end of the recipe, press Connect, and let the browser access the apps on the device if it asks' +
    (port === DEFAULT_PORT ? '' : ` (its Server URL must be http://localhost:${port})`);

async function body_of(request: IncomingMessage): Promise<unknown> {
    if (!request.headers['content-type']?.startsWith('application/json')) {
        throw new Error('JSON expected');
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request) {
        size += chunk.length;
        if (size > MAX_BODY) throw new RangeError('too large');
        chunks.push(chunk);
    }
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (typeof body !== 'object' || body === null) {
        throw new Error('object expected');
    }
    return body;
}

function check_state(body: unknown): PageState {
    const { recipe, input, connector_index } = body as PageState;
    if (!Array.isArray(recipe) || typeof input !== 'string' || !Number.isInteger(connector_index)) {
        throw new Error('not a recipe');
    }
    return body as PageState;
}
