// clingo with 64-bit addresses in a web worker: up to 16 GB of memory, a bit slower (see settings.clingo_64)
import clingo from '$lib/clingo6/clingo64.js';
import clingo_dl_js from '$lib/clingo6/clingo-dl64.js?url';
import clingo_dl_wasm from '$lib/clingo6/clingo-dl64.wasm?url';
import { serve } from '$lib/clingo.worker.serve';

serve(clingo, { js: clingo_dl_js, wasm: clingo_dl_wasm });
