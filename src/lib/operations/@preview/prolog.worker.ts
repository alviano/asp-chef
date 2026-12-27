import { answer_in_worker } from './prolog';

onmessage = ({ data }) => answer_in_worker(data, message => postMessage(message));
