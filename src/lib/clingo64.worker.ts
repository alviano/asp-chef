// clingo with 64-bit addresses in a web worker: up to 16 GB of memory, a bit slower (see settings.clingo_64)
import clingo from '$lib/clingo6/clingo64.js';
import clingo_dl_js from '$lib/clingo6/clingo-dl64.js?url';
import clingo_dl_wasm from '$lib/clingo6/clingo-dl64.wasm?url';
import clingcon_js from '$lib/clingo6/clingcon64.js?url';
import clingcon_wasm from '$lib/clingo6/clingcon64.wasm?url';
import clingo_lpx_js from '$lib/clingo6/clingo-lpx64.js?url';
import clingo_lpx_wasm from '$lib/clingo6/clingo-lpx64.wasm?url';
import { serve } from '$lib/clingo.worker.serve';

serve(clingo, {
    dl: { js: clingo_dl_js, wasm: clingo_dl_wasm },
    clingcon: { js: clingcon_js, wasm: clingcon_wasm },
    lpx: { js: clingo_lpx_js, wasm: clingo_lpx_wasm },
});
