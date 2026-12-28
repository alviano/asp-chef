import { lock_worker } from '$lib/core/lock_worker';
import { answer_in_worker } from './prolog';

lock_worker(self);      // today the JavaScript of the programs fails in a worker: this is for the day it does not

onmessage = ({ data }) => answer_in_worker(data, message => postMessage(message));
