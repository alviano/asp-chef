// SWI Prolog in WebAssembly. Its programs can run JavaScript, with := and js_script/2 of library(wasm), where it runs:
// in the browser it must be a web worker (prolog.worker.ts), as the page can read the API keys and tokens. In Node,
// JavaScript and commands are not available to them (tested in runner.test.ts).
// Prolog has no reliable way to stop itself after some time: who runs it in a worker terminates the worker.

import type { Atom } from '$lib/core/atoms';
import { computed2term } from '$lib/core/decimals';

export interface PrologTask {
    program: string;
    /** Terms of Prolog (`term_of_atom`), added after the clauses of the program; those for predicates of Prolog itself are ignored. */
    facts: string[];
    query: string;
    /** How many answers, at most (0 for all). */
    number: number;
}

/** What is wrong, and where if it is known (the line starts from 1, the column from 0). */
export interface PrologProblem {
    message: string;
    source?: 'program' | 'query';
    line?: number;
    column?: number;
}

/** What a worker says: it is ready (the time starts), then the answers or the problem. */
export type PrologMessage = { ready: true } | { answers: string[][] } | { problem: PrologProblem };

export class PrologError extends Error {
    readonly problem: PrologProblem;

    constructor(problem: PrologProblem) {
        super(problem.message);
        this.problem = problem;
    }
}

/** The task was stopped by who started it: there is no answer to wait for. */
export class PrologStopped extends Error {
    constructor() {
        super('Terminated');
    }
}

// Terms are sent as lists of strings: [kind, text or arguments...], as those of JavaScript lose some differences (a and "a",
// 2 and 2.0, terms and lists). The errors of a program are messages for SWI Prolog, that ignores the wrong clauses.
const HELPER = String.raw`
:- module(asp_chef, []).
:- dynamic([problem/3, fact/1, loading/0]).
:- multifile([user:message_hook/3, system:term_expansion/2]).
:- dynamic([user:message_hook/3, system:term_expansion/2]).

user:message_hook(Term, Kind, _) :-
    asp_chef:loading,
    (   asp_chef:is_problem(Term, Kind, Error) -> asp_chef:add_problem(Error)
    ;   Term = discontiguous(_, _)      % the facts are at the end: the others go on to the console, as a directive that fails
    ).

is_problem(init_goal(goal_raised(Error), _), _, Error) :- !.
is_problem(initialization_error(_, Error, Place), _, at(Error, Place)) :- !.
is_problem(init_goal(goal_raised(Error), _, _), _, Error) :- !.
is_problem(Term, error, Term).

add_problem(at(Error, _:Line)) :- integer(Line), !, text_of(Error, Text), assertz(problem(Text, Line, 0)).
add_problem(at(Error, _)) :- !, add_problem(Error).
add_problem(initialization_error(_, Error, Place)) :- !, add_problem(at(Error, Place)).
add_problem(Error) :-
    text_of(Error, Text),
    ( place_of(Error, Line, Column) -> true ; Line = 0, Column = 0 ),
    assertz(problem(Text, Line, Column)).

place_of(error(syntax_error(_), stream(_, Line, Column, _)), Line, Column) :- !.
place_of(error(syntax_error(_), file(_, Line, Column, _)), Line, Column) :- !.
place_of(error(syntax_error(_), string(String, Position)), Line, Column) :- !,
    sub_string(String, 0, Position, _, Before),
    split_string(Before, "\n", "", Lines),
    length(Lines, Line), last(Lines, Last), string_length(Last, Column).
place_of(_, Line, 0) :- source_location('/asp_chef_program', Line).       % not the line of a library

text_of(error(resource_error(stack), _), "Out of memory: is there a recursion without an end?") :- !.
text_of(problem(Text), Text) :- string(Text), !.
text_of(Error, Text) :- Error \= error(_, _), !, format(string(Text), "Not caught: ~p", [Error]).
text_of(Error, Text) :-
    Error = error(Formal, Context),
    % who failed, but not the calls that led there
    ( nonvar(Context), Context = context(Who, Why), nonvar(Who), \+ Formal = existence_error(_, _) -> Message = error(Formal, context(Who, Why)) ; Message = error(Formal, _) ),
    ( catch('$messages':translate_message(Message, Lines, []), _, fail), Lines \= [] -> true ; Lines = ['~p'-[Error]] ),
    with_output_to(string(Long), (current_output(Out), print_message_lines(Out, '', Lines))),
    split_string(Long, "", " \n\t", [Text]).

% the facts are added at the end of the program, as if they were written there: a predicate can be in both
system:term_expansion(end_of_file, Terms) :-
    asp_chef:loading,
    prolog_load_context(source, '/asp_chef_program'),
    findall(Fact, retract(asp_chef:fact(Fact)), Facts),
    Facts \= [],
    append(Facts, [end_of_file], Terms).

add_fact(Text) :-
    ( catch(term_string(Fact, Text), _, fail), callable(Fact), ground(Fact), Fact \== end_of_file,
      \+ predicate_property(system:Fact, defined) -> assertz(fact(Fact)) ; true ).

load(Program, Facts) :-
    maplist(add_fact, Facts),
    assertz(loading),
    setup_call_cleanup(open_string(Program, Stream),
        catch(load_files(user:'/asp_chef_program', [stream(Stream)]), Error, add_problem(Error)), close(Stream)),
    retractall(loading).

first_problem([Text, Line, Column]) :- problem(Text, L, C), !, term_string(L, Line), term_string(C, Column).

% the dot at the end of the query can be missing
read_query(Query, Goal, Names) :-
    catch(read_terms(Query, Goal, Names, Next), Error, true),
    (   var(Error) -> true
    ;   Error = error(syntax_error(end_of_file), _), string_concat(Query, "\n.", WithDot),
        catch(read_terms(WithDot, Goal, Names, Next), _, fail) -> true
    ;   throw(Error)
    ),
    ( Goal == end_of_file -> throw(problem("The query is empty")) ; true ),
    ( Next == end_of_file -> true ; throw(problem("There is more than one query: write one, with a comma (and) or a semicolon (or) between its parts")) ).

read_terms(Text, Goal, Names, Next) :-
    setup_call_cleanup(open_string(Text, Stream), (
        read_term(Stream, Goal, [variable_names(Names), module(user)]),
        ( Goal == end_of_file -> true ; read_term(Stream, Next, [module(user)]) )
    ), close(Stream)).

answer(Query, Answer) :-
    catch(read_query(Query, Goal, Names), Error, true),
    (   nonvar(Error)
    ->  text_of(Error, Text),
        ( place_of(Error, L, C) -> true ; L = 0, C = 0 ),
        term_string(L, Line), term_string(C, Column),
        Answer = ["query", Text, Line, Column]
    ;   catch(user:Goal, Thrown, true),
        (   nonvar(Thrown)
        ->  text_of(Thrown, Text), Answer = ["error", Text]
        ;   shown(Names, Shown), sort(1, @<, Shown, Sorted),
            catch((maplist(encode_binding, Sorted, Terms), Answer = ["answer", Terms]), Wrong,
                ( Wrong =.. [Kind, Name] -> atom_string(Kind, KindText), atom_string(Name, NameText), Answer = [KindText, NameText]
                ; text_of(Wrong, WrongText), Answer = ["error", WrongText] ))
        )
    ).

shown([], []).
shown([Name=_|Rest], Shown) :- sub_atom(Name, 0, _, _, '_'), !, shown(Rest, Shown).
shown([Binding|Rest], [Binding|Shown]) :- shown(Rest, Shown).

encode_binding(Name=Value, Term) :- (   \+ ground(Value) -> throw(no_value(Name))
    ;   \+ acyclic_term(Value) -> throw(cyclic(Name))
    ;   encode(Value, Term)
    ).

encode(X, ["integer", S]) :- integer(X), !, term_string(X, S).
encode(X, ["float", S]) :- float(X), !, float_text(X, S).
encode(X, ["string", X]) :- string(X), !.
encode([], ["tuple"]) :- !.
encode(X, ["atom", S]) :- atom(X), !, atom_string(X, S).
encode(X, ["tuple"|Terms]) :- is_list(X), !, maplist(encode, X, Terms).
encode((A, B), ["tuple"|Terms]) :- !, conjuncts((A, B), Xs), maplist(encode, Xs, Terms).
encode(X, ["term", Name|Terms]) :-
    compound(X), \+ is_dict(X), compound_name_arguments(X, Functor, Arguments), atom(Functor), is_name(Functor), !,
    atom_string(Functor, Name), maplist(encode, Arguments, Terms).
encode(X, ["string", S]) :- with_output_to(string(S), print(X)).

float_text(X, "Infinity") :- X =:= inf, !.
float_text(X, "-Infinity") :- X =:= -inf, !.
float_text(X, "NaN") :- X =\= X, !.
float_text(X, S) :- format(string(S), "~w", [X]).

conjuncts(X, [X]) :- \+ X = (_, _), !.
conjuncts((A, B), [A|Xs]) :- conjuncts(B, Xs).

is_name(Name) :- Name \== not, atom_codes(Name, Codes), after_marks(Codes, [First|Rest]), between(0'a, 0'z, First), !, maplist(is_name_code, Rest).
after_marks([C|Codes], Rest) :- memberchk(C, [0'_, 0'']), !, after_marks(Codes, Rest).
after_marks(Codes, Codes).
is_name_code(C) :- ( between(0'a, 0'z, C) ; between(0'A, 0'Z, C) ; between(0'0, 0'9, C) ; C =:= 0'_ ; C =:= 0'' ), !.
`;

/** A string of clingo, that has these escapes only (not \t). */
const quote = (text: string) => `"${text.replace(/[\\"]/g, '\\$&').replaceAll('\n', '\\n')}"`;

/**
 * An atom (or a term) of clingo, as a term of Prolog. Its text is not one, or is another term: a' and _a are not constants,
 * and rem or dynamic are operators. Tuples are those of Prolog, or lists if they have less than two elements.
 */
export function term_of_atom({ predicate, functor = predicate, terms = [], string, str, strongly_negated }: Atom): string {
    if (string !== undefined) {
        return quote(string.replace(/\\([\\"n])/g, (_all, char) => char === 'n' ? '\n' : char));
    }
    if (functor === undefined) {
        return str;         // a number
    }
    const args = terms.map(term_of_atom);
    if (functor === '') {
        return args.length < 2 ? `[${args.join()}]` : args.reduceRight((rest, arg) => `','(${arg},${rest})`);
    }
    const name = `'${functor.replaceAll("'", "\\'")}'`;
    const term = args.length > 0 ? `${name}(${args.join()})` : name;
    return strongly_negated ? `-(${term})` : term;
}

type Encoded = [string, ...any[]];

const NAME = /^[_']*[a-z][\w']*$/;

/** The strings of Prolog are objects in JavaScript. */
const plain = (value: any): any => Array.isArray(value) ? value.map(plain) : String(value);

/** A term of clingo, from one of Prolog. */
function term_of([kind, ...content]: Encoded): string {
    switch (kind) {
        case 'integer': return Number.isSafeInteger(Number(content[0])) ? content[0] : quote(content[0]);
        case 'float': return computed2term(Number(content[0]), true);
        case 'atom': return NAME.test(content[0]) && content[0] !== 'not' ? content[0] : quote(content[0]);
        case 'tuple': return `(${content.map(term_of).join(',')}${content.length === 1 ? ',' : ''})`;
        case 'term': return content.length === 1 ? content[0] : `${content[0]}(${content.slice(1).map(term_of).join(',')})`;
        default: return quote(content[0]);
    }
}

const MAX_PRINTED = 1000;
const HALTED = 'Prolog was stopped by the program, with halt: remove it, there is no need to';

/** The program for Prolog, loaded: swipl-wasm is large, and it is loaded when the operation runs, not when the app starts. */
export async function load_prolog(): Promise<(task: PrologTask) => string[][]> {
    const { default: SWIPL } = await import('swipl-wasm');
    // what a program prints is for the console: in Node, the standard output has the results (or the messages of a server)
    let printed = 0;
    const print = (text: string) => {
        if (++printed <= MAX_PRINTED) {
            console.warn(printed < MAX_PRINTED ? text : 'Prolog prints other lines, that are not shown');
        }
    };
    const swipl = await SWIPL({ arguments: ['-q'], print, printErr: print } as object);
    const prolog = swipl.prolog as any;        // any: the declarations of swipl-wasm lack load_string(), and the queries
    await prolog.load_string(HELPER, '/asp_chef.pl');

    /** The solutions, each one as its bindings; an error of Prolog is thrown. */
    function* solutions(goal: string, input: object) {
        const query = prolog.query(goal, input);
        try {
            for (;;) {
                const { done, value, error, message } = query.next();
                if (error) {
                    throw new PrologError({ message: typeof message === 'string' ? message : HALTED });
                }
                if (value) {
                    yield value;
                }
                if (done) {
                    return;
                }
            }
        } catch (error) {
            // halt ends the program that WebAssembly runs: this Prolog cannot be used any longer
            throw (error as Error)?.name === 'ExitStatus' ? new PrologError({ message: HALTED }) : error;
        } finally {
            try {
                query.close();
            } catch { /* it ended with an error */ }
        }
    }

    return ({ program, facts, query, number }) => {
        for (const _loaded of solutions('asp_chef:load(Program, Facts)', { Program: program, Facts: facts })) { /* once */ }
        for (const { Problem } of solutions('asp_chef:first_problem(Problem)', {})) {
            const [message, line, column] = plain(Problem);
            throw new PrologError({ message, source: 'program', line: Number(line) || undefined, column: Number(column) });
        }

        // a model is a set of atoms: an answer found twice is one
        const answers = new Map<string, string[]>();
        for (const { Answer } of solutions('asp_chef:answer(Query, Answer)', { Query: query })) {
            const [kind, content, line, column] = plain(Answer);
            if (kind === 'query') {
                throw new PrologError({ message: content, source: 'query', line: Number(line) || undefined, column: Number(column) });
            } else if (kind === 'error') {
                throw new PrologError({ message: content });
            } else if (kind === 'cyclic') {
                throw new PrologError({ message: `The variable ${content} of the query has a term without an end, that contains itself` });
            } else if (kind === 'no_value') {
                throw new PrologError({ message: `The variable ${content} of the query has no value in an answer, or a part of it has none: ` +
                    `call it _${content} to leave it out (e.g., if it is only inside findall/3), or give it one (e.g., with label/1 for constraints)` });
            }
            const terms = content.map(term_of);
            answers.set(terms.join(','), terms);
            if (answers.size === number) {
                break;
            }
        }
        return [...answers.values()];
    };
}

/** Answer in a worker, with the messages for who started it. Prolog starts again for each task: nothing is left by the ones before. */
export async function answer_in_worker(task: PrologTask, post: (message: PrologMessage) => void) {
    try {
        const answer = await load_prolog();
        post({ ready: true });
        post({ answers: answer(task) });
    } catch (error) {
        post({ problem: error instanceof PrologError ? error.problem :
            { message: error instanceof RangeError ? 'An answer has a term that is too deep, or too large' : String(error?.message ?? error) } });
    }
}

/** A worker that answers the tasks it receives (`answer_in_worker`). */
export interface PrologWorker {
    send(task: PrologTask): void;
    stop(): void;
    /** It has something to do, or not: in Node, an idle worker does not keep the process alive. */
    busy?(busy: boolean): void;
}

const IDLE = 1000;      // ms

/**
 * Runs tasks in a worker, one at a time: a task still running is stopped, by stopping the worker. The worker is kept for the
 * next models, as its start takes longer than most programs, and stopped when it has nothing to do for a while.
 */
export class PrologRunner {
    private worker?: PrologWorker;
    private fail?: (error: Error) => void;
    private idle?: ReturnType<typeof setTimeout>;
    private readonly start: (on_message: (message: PrologMessage) => void, on_error: (error: Error) => void) => PrologWorker;
    private on_message: (message: PrologMessage) => void = () => { /* no task */ };

    constructor(start: PrologRunner['start']) {
        this.start = start;
    }

    /** Stop the worker, and its task if there is one. */
    stop(error: Error = new PrologStopped()) {
        clearTimeout(this.idle);
        this.worker?.stop();
        this.worker = undefined;
        this.fail?.(error);
    }

    async run(task: PrologTask, timeout: number): Promise<string[][]> {
        if (this.fail) {
            this.stop();
        }
        clearTimeout(this.idle);
        let timer: ReturnType<typeof setTimeout>;
        let fail: PrologRunner['fail'];
        try {
            return await new Promise<string[][]>((resolve, reject) => {
                this.fail = fail = reject;
                this.on_message = message => {
                    if ('ready' in message) {
                        timer = setTimeout(() => this.stop(new Error(`TIMEOUT ${timeout} seconds (it can be increased with a Set Timeout ingredient)`)), timeout * 1000);
                    } else if ('problem' in message) {
                        reject(new PrologError(message.problem));
                    } else {
                        resolve(message.answers);
                    }
                };
                if (this.worker === undefined) {
                    const worker: PrologWorker = this.worker = this.start(
                        message => { if (this.worker === worker) this.on_message(message); },
                        error => { if (this.worker === worker) this.stop(error); });
                }
                this.worker.busy?.(true);
                this.worker.send(task);
            });
        } finally {
            clearTimeout(timer);
            if (this.fail === fail) {       // otherwise another task has taken the place of this one
                this.fail = undefined;
                if (this.worker) {
                    this.worker.busy?.(false);
                    this.idle = setTimeout(() => this.stop(), IDLE);
                    (this.idle as { unref?: () => void }).unref?.();
                }
            }
        }
    }
}
