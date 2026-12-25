/** The Emscripten module of clingo 6 (clingo.js and clingo.wasm, built by clingo6/build.sh). */
export interface ClingoModule {
    ccall(name: 'run', result: 'number', types: ['string', 'string'], args: [program: string, options: string]): number;
}
declare const clingo: (params?: Record<string, unknown>) => Promise<ClingoModule>;
export default clingo;
