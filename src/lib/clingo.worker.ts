// clingo in a web worker: up to 4 GB of memory
// Built by clingo6/build.sh. Its clingo.wasm is served with a hash in its name (Vite handles the URL in the module), so
// that it always matches this code, also in pages opened before an update.
import clingo from '$lib/clingo6/clingo.js';
import { serve } from '$lib/clingo.worker.serve';

serve(clingo);
