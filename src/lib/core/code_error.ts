// Errors of the code of the user (see code_operation.ts). Alone, as the workers import only this

/** An error of the code, and where it is if it is known: lines and columns start from 1, `end_column` is after the last one. */
export interface CodeProblem {
    message: string;
    line?: number;
    column?: number;
    end_column?: number;
}

export class CodeError extends Error {
    readonly problem: CodeProblem;

    constructor(problem: CodeProblem) {
        super(problem.message);
        this.problem = problem;
    }
}

/** What a worker says of an error thrown by JavaScript code (anything can be thrown). */
export function thrown(error: unknown): { err: string, stack?: string } {
    if (error instanceof Error) {
        return { err: String(error), stack: error.stack };
    }
    return { err: (typeof error === 'object' && error !== null ? JSON.stringify(error) : String(error)) || 'Error' };
}
