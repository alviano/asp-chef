// Python in WebAssembly (Pyodide). Its programs can run JavaScript, with the module js, where it runs: in the browser it must
// be a web worker (python.worker.ts), as the page can read the API keys and tokens. In Node they have the rights of the user.

import type { Model } from '$lib/core/atoms';
import { CodeError, type CodeProblem } from '$lib/core/code_error';
import { type TaskMessage, TaskRunner, TaskStopped, type TaskWorker } from '$lib/core/task_runner';
import type { loadPyodide } from 'pyodide';

type PyodideConfig = NonNullable<Parameters<typeof loadPyodide>[0]>;

export interface PythonTask {
    code: string;
    input: Model[];
    /** The values of the options, or "DESCRIBE". */
    options: unknown;
}

export type PythonMessage = TaskMessage<unknown, CodeProblem>;

// The code is the body of an async function: its syntax tree is moved in one, so that lines and texts are those of the user.
// Only the text of the atoms goes back.
const HELPER = String.raw`
import ast, inspect, json, traceback

FILE = '<the code>'
FIELDS = {'predicate', 'terms', 'str', 'number', 'string', 'functor', 'strongly_negated'}

class Term(dict):
    """An atom or a term: atom.predicate is atom['predicate'], and None if there is none."""
    def __getattr__(self, name):
        if name in FIELDS:
            return self.get(name)
        raise AttributeError(f"atoms and terms have no {name!r}, only {', '.join(sorted(FIELDS))}")

def term_of(pairs):
    # numbers with all their digits, and 1.0 is not 1
    if 'number' in pairs:
        for number in (int, float):
            try:
                pairs['number'] = number(pairs['str'])
                break
            except ValueError:
                pass
    return Term(pairs)

def plain_atom(atom):
    return {'str': atom['str']} if isinstance(atom, dict) and isinstance(atom.get('str'), str) else atom

def plain_list(value, plain):
    if isinstance(value, (str, bytes, dict)) or not hasattr(value, '__iter__'):
        return value
    return [plain(element) for element in value]

def problem_of(error, code):
    text = ''.join(traceback.format_exception_only(error)).strip()
    if isinstance(error, SyntaxError) and error.filename == FILE:
        same_line = error.end_lineno == error.lineno and error.end_offset
        return {'message': f'{type(error).__name__}: {error.msg}', 'line': error.lineno, 'column': max(error.offset or 1, 1),
                'end_column': error.end_offset if same_line else 0}
    frames = [frame for frame in traceback.extract_tb(error.__traceback__) if frame.filename == FILE]
    if not frames:
        return {'message': text}
    frame, lines = frames[-1], code.split('\n')
    if frame.lineno is None or frame.lineno > len(lines):
        return {'message': text}
    # positions are bytes
    line = lines[frame.lineno - 1].encode()
    column = lambda offset: len(line[:offset or 0].decode(errors='ignore')) + 1
    same_line = frame.end_lineno == frame.lineno
    return {'message': text, 'line': frame.lineno, 'column': column(frame.colno),
            'end_column': column(frame.end_colno) if same_line else column(len(line))}

async def run(code, data):
    try:
        tree = ast.parse(code, FILE)
        function = ast.parse('async def operation(input, options): pass').body[0]
        function.body = tree.body or function.body
        module = ast.Module([function], [])
        names = {'__name__': '__main__'}
        exec(compile(module, FILE, 'exec', dont_inherit=True), names)
        data = json.loads(data)
        result = names['operation'](json.loads(data['input'], object_hook=term_of), data['options'])
        if inspect.isasyncgen(result):
            raise TypeError('the code must return the models, not yield them')
        result = await result
        if result is None:
            return '{}'
        if data['options'] != 'DESCRIBE':
            result = plain_list(result, lambda model: plain_list(model, plain_atom))
        return json.dumps({'result': result}, default=repr)
    except BaseException as error:
        return json.dumps({'problem': problem_of(error, code)})

run
`;

/** Python, ready to run tasks: `load` gets the libraries of Pyodide that the code imports. */
async function load_python(config: PyodideConfig) {
    const { loadPyodide } = await import('pyodide');
    const python = await loadPyodide({ ...config, stdout: line => console.log(line), stderr: line => console.warn(line) });
    const run = python.runPython(HELPER, { globals: python.toPy({}) }) as (code: string, data: string) => Promise<string>;
    return {
        async load(code: string) {
            const problems: string[] = [];
            await python.loadPackagesFromImports(code, { messageCallback: () => { /* not for the user */ }, errorCallback: message => { problems.push(message); } });
            if (problems.length > 0) {
                throw new Error(problems.join('\n'));
            }
        },
        run: async ({ code, input, options }: PythonTask): Promise<{ result?: unknown, problem?: CodeProblem }> =>
            JSON.parse(await run(code, JSON.stringify({ input: JSON.stringify(input), options }))),
    };
}

/** What a worker does with its messages: a task to prepare, or the number of the one to run, if it is still wanted. */
export function answer_in_worker(post: (message: PythonMessage) => void, config: PyodideConfig) {
    let python: ReturnType<typeof load_python> | undefined;
    let last: { task: PythonTask, number: number } | undefined;

    async function prepare(message: { task: PythonTask, number: number }) {
        last = message;
        let problem: string | undefined, loaded = false;
        try {
            const { load } = await (python ??= load_python(config));
            loaded = true;
            await load(message.task.code);
        } catch (error) {
            problem = `Cannot load Python, or a library: ${(error as Error)?.message ?? error}`;
        }
        if (last === message) {     // otherwise the recipe was changed in the meantime
            post(problem === undefined ? { ready: message.number } : { problem: { message: problem }, fatal: !loaded });
        }
    }

    async function run(number: number) {
        if (last?.number !== number) {
            return;
        }
        try {
            const { result, problem } = await (await python!).run(last.task);
            post(problem ? { problem } : { answers: result });
        } catch (error) {       // not an exception of Python: it cannot go on
            post({ problem: { message: String((error as Error)?.message ?? error) }, fatal: true });
        }
    }

    return (message: { task: PythonTask, number: number } | { go: number }) => 'go' in message ? run(message.go) : prepare(message);
}

/** A worker for `PythonRunner`, that gives its messages to `answer_in_worker`. */
export function python_worker(post: (message: unknown) => void, stop: () => void): TaskWorker<PythonTask> {
    return { send: (task, number) => post({ task, number }), go: number => post({ go: number }), stop };
}

/**
 * Runs code in a worker (`answer_in_worker`). A task waits for the one before, that can be of another ingredient that asks its
 * code for the options. The start is slow: the worker is kept for two minutes.
 */
export class PythonRunner {
    private readonly runner: TaskRunner<PythonTask, unknown, CodeProblem>;
    private queue: Promise<unknown> = Promise.resolve();
    private stops = 0;

    constructor(start: ConstructorParameters<typeof TaskRunner<PythonTask, unknown, CodeProblem>>[0]) {
        this.runner = new TaskRunner(start, problem => new CodeError(problem), 120_000);
    }

    run(task: PythonTask, timeout: number): Promise<unknown> {
        const stops = this.stops;
        const result = this.queue.then(() => {
            if (this.stops !== stops) {
                throw new TaskStopped();
            }
            return this.runner.run(task, timeout);
        });
        this.queue = result.catch(() => undefined);
        return result;
    }

    /** Stop the tasks; Python is kept if it is not running code. */
    stop_tasks() {
        this.stops++;
        this.runner.stop_task();
    }

    /** Stop Python, and what its programs left there. */
    stop() {
        this.stops++;
        this.runner.stop();
    }
}
