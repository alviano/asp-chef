import { expect, it } from 'vitest';
import { PythonRunner, type PythonTask } from './python';

const task = (code: string): PythonTask => ({ code, input: [], options: {} });

/** Workers that answer with the code, or never. */
function runner() {
    const log: string[] = [];
    let count = 0;
    const python = new PythonRunner(on_message => {
        const name = ++count;
        let last = '';
        return {
            send: ({ code }, number) => {
                log.push(`load ${code}`);
                setTimeout(() => on_message({ ready: number }), code === 'slow' ? 100 : 0);
                last = code;
            },
            go: () => {
                const code = last;
                log.push(`${name}: ${code}`);
                setTimeout(() => {
                    if (code === 'fatal') {
                        on_message({ problem: { message: 'broken' }, fatal: true });
                    } else if (code !== 'forever') {
                        on_message({ answers: code });
                    }
                });
            },
            stop: () => { log.push(`${name} stopped`); },
        };
    });
    return { python, log, runs: () => log.filter(line => !line.startsWith('load')) };
}

it('a task waits for the one before', async () => {
    const { python, runs } = runner();
    expect(await Promise.all([python.run(task('a'), 5), python.run(task('b'), 5)])).toEqual(['a', 'b']);
    expect(runs()).toEqual(['1: a', '1: b']);
});

it('stops the tasks, also those that wait, and keeps Python if it has nothing to do', async () => {
    const { python, runs } = runner();
    const stopped = Promise.allSettled([python.run(task('forever'), 5), python.run(task('b'), 5)]);
    await new Promise(resolve => setTimeout(resolve, 20));
    python.stop_tasks();
    expect((await stopped).map(result => (result as PromiseRejectedResult).reason?.message)).toEqual(['Terminated', 'Terminated']);
    expect(await python.run(task('c'), 5)).toBe('c');
    python.stop_tasks();
    expect(await python.run(task('d'), 5)).toBe('d');
    python.stop();
    expect(runs()).toEqual(['1: forever', '1 stopped', '2: c', '2: d', '2 stopped']);
});

it('starts again after a timeout, or if Python is broken', async () => {
    const { python, runs } = runner();
    await expect(python.run(task('forever'), 0.05)).rejects.toThrow('TIMEOUT 0.05 seconds');
    await expect(python.run(task('fatal'), 5)).rejects.toThrow('broken');
    expect(await python.run(task('a'), 5)).toBe('a');
    expect(runs()).toEqual(['1: forever', '1 stopped', '2: fatal', '2 stopped', '3: a']);
});

it('goes on loading Python if the recipe changes in the meantime, without running the old code', async () => {
    const { python, log } = runner();
    const old = expect(python.run(task('slow'), 5)).rejects.toThrow('Terminated');
    await new Promise(resolve => setTimeout(resolve, 20));
    python.stop_tasks();
    await old;
    expect(await python.run(task('a'), 5)).toBe('a');
    await new Promise(resolve => setTimeout(resolve, 120));     // the old one is ready
    expect(log).toEqual(['load slow', 'load a', '1: a']);
});
