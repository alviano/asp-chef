// clingo with 64-bit addresses in a web worker: up to 16 GB of memory, a bit slower (see settings.clingo_64)
import clingo from '$lib/clingo6/clingo64.js';
import { serve } from '$lib/clingo.worker.serve';

serve(clingo);
