import { version } from 'pyodide';
import { lock_worker } from '$lib/core/lock_worker';
import { answer_in_worker } from './python';

lock_worker(self);

// Python and its libraries come from the CDN, in the version of the package
const answer = answer_in_worker(message => postMessage(message), { indexURL: `https://cdn.jsdelivr.net/pyodide/v${version}/full/` });

onmessage = ({ data }) => answer(data);
