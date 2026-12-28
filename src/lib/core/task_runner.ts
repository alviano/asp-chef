// Programs that run in a worker, as a program that does not end can only be stopped with its worker. No Svelte, no DOM: the
// worker is a web worker, or a thread of Node.

/** What a worker says of its task: it is ready (the time starts), then the answers or the problem. */
export type TaskMessage<Answers, Problem> = {
    /** True, or the number of the task if the worker waits for `go`. */
    ready: true | number;
} | { answers: Answers } | {
    problem: Problem;
    /** The worker cannot be used again. */
    fatal?: boolean;
};

export interface TaskWorker<Task> {
    send(task: Task, number: number): void;
    stop(): void;
    /**
     * Run the task that is ready. With it, a task that is not ready yet can be left without stopping the worker: what the worker
     * is loading, maybe slowly, is for the next one.
     */
    go?(number: number): void;
    /** It has something to do, or not: in Node, an idle worker does not keep the process alive. */
    busy?(busy: boolean): void;
}

/** The task was stopped by who started it: there is no answer to wait for. */
export class TaskStopped extends Error {
    constructor() {
        super('Terminated');
    }
}

export const timeout_message = (seconds: number) => `TIMEOUT ${seconds} seconds (it can be increased with a Set Timeout ingredient)`;

/**
 * Runs tasks in a worker, one at a time: a task still running is stopped, by stopping the worker. The worker is kept for the
 * next models, as its start takes longer than most programs, and stopped when it has nothing to do for `idle_ms`.
 */
export class TaskRunner<Task, Answers, Problem> {
    private worker?: TaskWorker<Task>;
    private fail?: (error: Error) => void;
    private idle?: ReturnType<typeof setTimeout>;
    private number = 0;     // of the last task
    private running = false;
    private readonly start: (on_message: (message: TaskMessage<Answers, Problem>) => void, on_error: (error: Error) => void) => TaskWorker<Task>;
    private readonly error_of: (problem: Problem) => Error;
    private readonly idle_ms: number;
    private on_message: (message: TaskMessage<Answers, Problem>) => void = () => { /* no task */ };

    constructor(start: TaskRunner<Task, Answers, Problem>['start'], error_of: (problem: Problem) => Error, idle_ms: number) {
        this.start = start;
        this.error_of = error_of;
        this.idle_ms = idle_ms;
    }

    /** Stop the worker, and its task if there is one. */
    stop(error: Error = new TaskStopped()) {
        clearTimeout(this.idle);
        this.worker?.stop();
        this.worker = undefined;
        this.fail?.(error);
    }

    /** Stop the task, if there is one: a worker with nothing to do is kept. */
    stop_task() {
        if (this.fail && !this.running && this.worker?.go) {
            this.fail(new TaskStopped());
        } else if (this.fail) {
            this.stop();
        }
    }

    async run(task: Task, timeout: number): Promise<Answers> {
        this.stop_task();
        clearTimeout(this.idle);
        const number = ++this.number;
        this.running = false;
        let timer: ReturnType<typeof setTimeout>;
        let fail: (error: Error) => void;
        try {
            return await new Promise<Answers>((resolve, reject) => {
                this.fail = fail = reject;
                this.on_message = message => {
                    if ('ready' in message) {
                        if (this.running || (message.ready !== true && message.ready !== number)) {
                            return;     // of a task that was left, or sent by the code
                        }
                        this.running = true;
                        this.worker?.go?.(number);
                        timer = setTimeout(() => this.stop(new Error(timeout_message(timeout))), timeout * 1000);
                    } else if ('answers' in message) {
                        resolve(message.answers);
                    } else if (message.fatal) {
                        this.stop(this.error_of(message.problem));
                    } else {
                        reject(this.error_of(message.problem));
                    }
                };
                if (this.worker === undefined) {
                    const worker: TaskWorker<Task> = this.worker = this.start(
                        message => { if (this.worker === worker) this.on_message(message); },
                        error => { if (this.worker === worker) this.stop(error); });
                }
                this.worker.busy?.(true);
                this.worker.send(task, number);
            });
        } finally {
            clearTimeout(timer!);
            if (this.fail === fail!) {       // otherwise another task has taken the place of this one
                this.fail = undefined;
                if (this.worker) {
                    this.worker.busy?.(false);
                    this.idle = setTimeout(() => this.stop(), this.idle_ms);
                    (this.idle as { unref?: () => void }).unref?.();
                }
            }
        }
    }
}
