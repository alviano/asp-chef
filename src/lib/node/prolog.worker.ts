/*
 * SWI Prolog in a worker thread of Node, so that a program that does not end can be stopped by terminating the worker.
 * Started by `node_prolog` (runner.ts), that sends the programs with their queries.
 */
import { parentPort } from 'node:worker_threads';
import { answer_in_worker } from '../operations/@preview/prolog';

parentPort!.on('message', task => answer_in_worker(task, message => parentPort!.postMessage(message)));
