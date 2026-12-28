/** clingo 6 with clingcon (clingcon64.js and clingcon64.wasm, built by clingo6/build.sh). */
import type { ClingoModule } from './clingo.js';
declare const clingo: (params?: Record<string, unknown>) => Promise<ClingoModule>;
export default clingo;
