// clingo in a web worker: up to 4 GB of memory
// Built by clingo6/build.sh. Its clingo.wasm is served with a hash in its name (Vite handles the URL in the module), so
// that it always matches this code, also in pages opened before an update.
import clingo from '$lib/clingo6/clingo.js';
import clingo_dl_js from '$lib/clingo6/clingo-dl.js?url';
import clingo_dl_wasm from '$lib/clingo6/clingo-dl.wasm?url';
import clingcon_js from '$lib/clingo6/clingcon.js?url';
import clingcon_wasm from '$lib/clingo6/clingcon.wasm?url';
import clingo_lpx_js from '$lib/clingo6/clingo-lpx.js?url';
import clingo_lpx_wasm from '$lib/clingo6/clingo-lpx.wasm?url';
import { serve } from '$lib/clingo.worker.serve';

serve(clingo, {
    dl: { js: clingo_dl_js, wasm: clingo_dl_wasm },
    clingcon: { js: clingcon_js, wasm: clingcon_wasm },
    lpx: { js: clingo_lpx_js, wasm: clingo_lpx_wasm },
});
