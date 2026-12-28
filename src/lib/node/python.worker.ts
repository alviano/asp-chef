/*
 * Python in a worker thread of Node, so that code that does not end can be stopped by terminating the worker.
 * Started by `node_python` (runner.ts), that sends the code with its input, and gives the folders of Python and of its libraries.
 */
import { parentPort, workerData } from 'node:worker_threads';
import { answer_in_worker } from '../operations/@preview/python';

parentPort!.on('message', answer_in_worker(message => parentPort!.postMessage(message), workerData));
