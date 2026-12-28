/** clingo 6 with clingo-lpx (clingo-lpx.js and clingo-lpx.wasm, built by clingo6/build.sh). */
import type { ClingoModule } from './clingo.js';
declare const clingo: (params?: Record<string, unknown>) => Promise<ClingoModule>;
export default clingo;
