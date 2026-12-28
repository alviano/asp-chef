/** clingo 6 with clingo-dl (clingo-dl64.js and clingo-dl64.wasm, built by clingo6/build.sh). */
import type { ClingoModule } from './clingo.js';
declare const clingo: (params?: Record<string, unknown>) => Promise<ClingoModule>;
export default clingo;
