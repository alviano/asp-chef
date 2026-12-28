/** The Emscripten module of clingo 6 (clingo.js and clingo.wasm, built by clingo6/build.sh). */
export interface ClingoModule {
    /** `run` and `expand` release the program and the templates, given by stringToNewUTF8. */
    ccall(name: 'run', result: 'number', types: ['pointer', 'string', 'pointer'], args: [program: number, options: string, templates: number]): number;
    /** Writes the program with the rules of its templates. `prefix`: of the ids of applications (empty: a digest of the program). */
    ccall(name: 'expand', result: 'number', types: ['pointer', 'pointer', 'string'], args: [program: number, templates: number, prefix: string]): number;
    /** Writes the templates that the program defines, as JSON. */
    ccall(name: 'describe', result: 'number', types: ['pointer', 'pointer'], args: [program: number, templates: number]): number;
    stringToNewUTF8(text: string): number;
}
declare const clingo: (params?: Record<string, unknown>) => Promise<ClingoModule>;
export default clingo;
