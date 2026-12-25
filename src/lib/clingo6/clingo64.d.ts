/** clingo 6 with 64-bit addresses (clingo64.js and clingo64.wasm, built by clingo6/build.sh). */
import type { ClingoModule } from './clingo.js';
declare const clingo: (params?: Record<string, unknown>) => Promise<ClingoModule>;
export default clingo;
