/** The Emscripten module of clingo 6 (clingo.js and clingo.wasm, built by clingo6/build.sh). */
export interface ClingoModule {
    /** `run` releases the program, given by stringToNewUTF8. */
    ccall(name: 'run', result: 'number', types: ['pointer', 'string'], args: [program: number, options: string]): number;
    stringToNewUTF8(text: string): number;
}
declare const clingo: (params?: Record<string, unknown>) => Promise<ClingoModule>;
export default clingo;
