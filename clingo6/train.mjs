// The programs that clingo is optimized for: build.sh runs them with TRAIN=1, on an engine that counts what is executed.
// Usage: node train.mjs clingo.js output.profraw [dl | clingcon | lpx]
// They are small, and of many kinds: what is never executed here is made small instead of fast. More runs of the same kind
// change nothing.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [engine, output, theory] = process.argv.slice(2);
const lines = (n, line) => Array.from({ length: n }, (_, i) => line(i)).join('\n');
const JSON_OUTPUT = '--outf=2 --sort-atoms=no';

const PROGRAMS = [
    // atoms from an operation above: numbers, names, strings, decimals, nested terms, long texts
    [lines(1500, i => `cell(${i % 40},${i / 40 | 0},"value ${i}"). edge(${i},${i * 7 % 1500}). __base64__("${'QUJD'.repeat(i % 20)}").`)],
    [lines(800, i => `item(name_${i},${i % 97}.${i % 89},f(g(${i},a),h("x",(${i % 7},b)))). -p(${-i}).`) + '\ntop(N) :- item(N,X,_), X > 90.5. #show top/1. #show N : item(N,_,_).'],
    [lines(300, i => `p${i}(X) :- q(X,Y), X > ${i % 5}, not r${i % 9}(X), Y != ${i}. % rule ${i}`) + '\nq(1..4,2). r1(2). %* a\ncomment *%'],
    // recursion, joins, arithmetic, negation, conditions
    ['edge(X,(X*7+K*K)\\300) :- X = 0..299, K = 1..3. path(X,Y) :- edge(X,Y), X < 25. path(X,Z) :- path(X,Y), edge(Y,Z). #show path/2.'],
    ['n(0,1). n(I+1,(X*31+7)\\10007) :- n(I,X), I < 3000. odd(I) :- n(I,X), X\\2 = 1. max(M) :- M = #max{X : n(_,X)}. last(X) :- n(X,_), not n(X+1,*).'],
    ['v((X*37)\\401) :- X = 1..70. next(X,Y) :- v(X), v(Y), X < Y, #false : v(Z), X < Z, Z < Y. pair((X,Y),|X-Y|) :- v(X), v(Y), X < Y, |X-Y| <= 9. #show next/2. #show pair/2.'],
    ['w(I,J,(I*J)\\17) :- I = 1..40, J = 1..30. s(I,S,N) :- I = 1..40, S = #sum{W,J : w(I,J,W)}, N = #count{W : w(I,_,W)}. low(I,M) :- I = 1..40, M = #min{W : w(I,_,W)}. big(I) :- s(I,S,_), #sum+{W,J : w(I,J,W)} > 100.'],
    ['price(I,I*0.25+1) :- I = 1..300. total(S) :- S = #sum{P,I : price(I,P)}. tax(I,@round(P*1.22,2)) :- price(I,P). grid(X) :- X = 0.0..5.0. half(P/2) :- price(_,P), P < 9.5.'],
    // functions of Lua, as those of ASP Chef
    ['#script (lua)\nlocal clingo = require("clingo")\nfunction text(...)\n  local res = ""\n  for _, x in ipairs({...}) do res = res .. tostring(x) end\n  return res\nend\n' +
        'function f(x) return x.number * 2 + 1 end\nfunction split(s) local res = {}; for w in string.gmatch(s.string, "[^ ]+") do table.insert(res, clingo.String(w)) end; return res end\n' +
        'function pair(x, y) return clingo.Function("pair", {x, y}) end\n#end.\na(X,@f(X),@text("item ",X,": ",f(X))) :- X = 1..400. w(@split("the words of a text")). b(@pair(X,1.5)) :- w(X).'],
    // models: one, some, all; with constraints, disjunctions, aggregates
    ['{q(I,1..12)} = 1 :- I = 1..12. :- q(I,J), q(K,J), I < K. :- q(I,J), q(K,L), I < K, |I-K| = |J-L|.', '40'],
    ['{a(1..10)}. b(X,Y,"text") :- a(X), Y = 1..5.', '0'],
    ['{a(1..6)}. b(X,f(X)) :- X = 1..150. c :- a(1), not a(2).', '0'],
    ['e(X,(X*X+K*3)\\60) :- X = 0..59, K = 1..2. {c(X,1..4)} = 1 :- X = 0..59. :- e(X,Y), X != Y, c(X,C), c(Y,C). #show c/2.', '10'],
    ['node(1..14). {next(X,Y) : node(Y), X != Y} = 1 :- node(X). :- node(Y), #count{X : next(X,Y)} != 1. reach(1). reach(Y) :- reach(X), next(X,Y). :- node(X), not reach(X). #show next/2.', '10'],
    ['{p(I,1..6)} = 1 :- I = 1..7. :- p(I,J), p(K,J), I < K.'],
    ['a(X) ; b(X) :- X = 1..60. c(X) :- a(X), not b(X). a(X) :- b(X), X < 9. b(X) :- a(X), X < 9. :- #count{X : a(X)} < 20.', '3'],
    ['{x(I,J) : J = 1..8} = 1 :- I = 1..40. :- J = 1..8, #count{I : x(I,J)} > 6. :- J = 1..8, #sum{I,I : x(I,J)} > 150. #show x/2.', '5'],
    // optimal models, with the strategies, and consequences
    ...['', ' --opt-strategy=usc,stratify'].flatMap(options => [
        ['{x(1..24)}. :- #sum{(I*37)\\23+1,I : x(I)} < 120. #minimize{(I*17)\\29+3,I : x(I)}.', `0 --opt-mode=optN${options}`],
        ['{x(J,1..4)} = 1 :- J = 1..9. #minimize{(J*M*7)\\11*0.5@2,J : x(J,M)}. :~ x(J,M), x(K,M), J < K. [1@1,J,K]', `0 --opt-mode=optN${options}`],
    ]),
    ...['cautious', 'brave'].map(mode => ['{a(X); b(X)} = 1 :- X = 1..80. c(X) :- a(X). c(X) :- b(X). :- a(X), a(X+1), X < 40.', `0 --enum-mode=${mode} --opt-mode=optN --quiet=1`]),
    // templates
    ['__template__("reachable"). __reach(X) :- from(X). __reach(Y) :- __reach(X), link(X,Y). reachable(X) :- __reach(X). __end__. ' +
        '__apply_template__("reachable", (from, first), (link, edge), (reachable, seen)). first(1). edge(X,X+1) :- X = 1..40.'],
    // atoms of a theory
    ['#theory t { term { + : 1, binary, left; - : 1, binary, left; - : 3, unary }; &before/0 : term, {<=,>=}, term, any }. ' +
        'task(1..60). len(T,T*0.5) :- task(T). &before{ start(X) - start(Y) } <= -D :- task(X), len(X,D), Y = X+1, task(Y). &before{ 0 - start(T) } <= 0 :- task(T).'],
    // reified programs
    ['{a(1..60)}. b(X) :- a(X), not a(X+1). :- #count{X : a(X)} > 9.', '1 --outf=3 --convert=reify'],
];
// only for the engine with clingo-dl: schedules with integers and decimals, long chains, all the relations, values of many models
const schedule = (jobs, machines, bound, decimal = '') => lines(jobs * machines, i => {
    const [job, step] = [i / machines | 0, i % machines];
    return `t(${job},${step},${(step * (job % 3 + 1) + job) % machines},${(i * 37) % 23 + 5}${decimal}).`;
}) + `\n&diff{ 0 - s(J,I) } <= 0 :- t(J,I,_,_). &diff{ s(J,I) - s(J,I+1) } <= -D :- t(J,I,_,D), t(J,I+1,_,_).
    1 {b(J,I,K,L); b(K,L,J,I)} 1 :- t(J,I,M,_), t(K,L,M,_), J < K. &diff{ s(J,I) - s(K,L) } <= -D :- b(J,I,K,L), t(J,I,_,D).
    &diff{ s(J,I) - 0 } <= ${bound}-D :- t(J,I,_,D). #show b/4.`;
const PROGRAMS_DL = [
    [schedule(8, 7, 150)], [schedule(8, 7, 110)], [schedule(7, 5, '100.5', '.25')], [schedule(4, 3, 90), '500'],
    ['n(1..2000). &diff{ x(N) - x(N+1) } <= -1 :- n(N). &diff{ 0 - x(1) } <= 0.'],
    ['{a(1..6)}. &diff{ x(I) - x(I+1) } < 3 :- a(I). &diff{ x(I) - x(J) } != 1 :- not a(I), J = I+2, a(J). b(I) :- a(I), &diff{ x(I) - 0 } >= 2. &diff{ x(1) - 0 } = 4.', '200'],
    [schedule(5, 4, 900) + ' &diff{ s(J,I) - end } <= -D :- t(J,I,_,D). &minimize{ end }. &show{ end; s/2 }.', '0 --quiet=1'],
    [schedule(4, 4, '900.5', '.5') + ' &diff{ s(J,I) - end } <= -D :- t(J,I,_,D). &minimize{ end }.', '0 --quiet=1 --fix-costs=90.5'],
];
// only for the engine with clingcon
const jobs = (jobs, machines, bound) => lines(jobs * machines, i => {
    const [job, step] = [i / machines | 0, i % machines];
    return `t(${job},${step},${(step * (job % 3 + 1) + job) % machines},${(i * 37) % 23 + 5}).`;
}) + `\n&dom{ 0..${bound} } = s(J,I) :- t(J,I,_,_). &dom{ 0..${bound} } = end. &sum{ s(J,I); D } <= s(J,I+1) :- t(J,I,_,D), t(J,I+1,_,_).
    &sum{ s(J,I); D } <= end :- t(J,I,_,D).`;
const DISJOINT = ' &disjoint{ s(J,I)@D : t(J,I,M,D) } :- t(_,_,M,_).';
const ORDER = ' 1 {b(J,I,K,L); b(K,L,J,I)} 1 :- t(J,I,M,_), t(K,L,M,_), J < K. &sum{ s(J,I); D } <= s(K,L) :- b(J,I,K,L), t(J,I,_,D). #show b/4.';
const PROGRAMS_CLINGCON = [
    [`${jobs(6, 5, 400)}${DISJOINT} &minimize{ end }.`, '1 --opt-mode=optN'], [`${jobs(6, 5, 60000)}${DISJOINT} &minimize{ end }.`, '0 --quiet=1'],
    [jobs(5, 4, 200) + ORDER + ' &minimize{ end }.', '0 --quiet=1'], [jobs(5, 4, 110) + ORDER], [jobs(4, 3, 90) + ORDER, '500'],
    [jobs(5, 4, 60000) + DISJOINT + ' &minimize{ end }. {late(J)} :- t(J,_,_,_). &sum{ s(J,3) } <= 60 :- not late(J), t(J,3,_,_). :~ late(J). [J+2@1,J]', '0 --quiet=1 --weak-in-objective'],
    ['p(1..12). &dom{ 1..12 } = q(N) :- p(N). &distinct{ q(N) : p(N) }. &distinct{ q(N)-N : p(N) }. &distinct{ q(N)+N : p(N) }.', '100'],
    ['item(1..14). {in(I)} :- item(I). &sum{ (I*7)\\11+2 : in(I) } = weight. &sum{ weight } <= 40. &sum{ (I*5)\\13+1 : in(I) } = value. &maximize{ value }. &show{ weight; value }.', '0 --opt-mode=optN'],
    ['&dom{ 1..9 } = s. &dom{ 1..9 } = m. &dom{ 0..9 } = V :- V = (e;n;d;o;r;y). &distinct{ s; e; n; d; m; o; r; y }. &sum{ 1000*s; 100*e; 10*n; d; 1000*m; 100*o; 10*r; e } = 10000*m + 1000*o + 100*n + 10*e + y.', '0'],
    ['{a(1..5)}. &sum{ x(I) } >= 3 :- a(I). &sum{ x(I) } < 2 :- not a(I), I = 1..5. &dom{ 0..5 } = x(I) :- I = 1..5. b(I) :- &sum{ x(I); -1*x(I+1) } > 1, I = 1..4. &sum{ x(I) : I = 1..5 } != 9. &dom{ 0..3; 7 } = y. &nsum{ y*x(1) } <= 12. &diff{ y - x(2) } >= 0.', '300'],
];
const ERRORS = ['a(X) :- not b(X).', 'a :- b(X, .', 'a(X+1) :- b(X). b("text"). {c}. d :- #sum{1.5 : c} = 2.'];

const { default: clingo } = await import(pathToFileURL(resolve(engine)));
const instance = await clingo({ print() { /* not needed */ }, printErr() { /* not needed */ } });
// only for the engine with clingo-lpx: linear programs, places to open, integers, constraints in bodies
const linear = (vars, constraints, scale = '') => lines(constraints, i => `&sum{ ${Array.from({ length: 5 }, (_, k) => `${(i * 7 + k * 5) % 9 + 1}${scale}*x(${(i * 11 + k * 13 + k * k) % vars})`).join('; ')} } <= ${(i * 37) % 200 + 50} .`) +
    `\nv(0..${vars - 1}). &dom{ 0..100 } = x(V) :- v(V). &maximize{ W*x(V) : v(V), W = V*7\\11+1 }.`;
const places = (clients, places) => `f(1..${places}). c(1..${clients}). d(C,(C*7)\\13+4) :- c(C). w(C,F,(C*F*5)\\9+1) :- c(C), f(F). {open(F)} :- f(F). &sum{ x(C,F) } >= 0 :- c(C), f(F).
    &sum{ x(C,F) : f(F) } = D :- d(C,D). &sum{ x(C,F) : c(C) } <= ${clients * 5} :- open(F). &sum{ x(C,F) : c(C) } <= 0 :- f(F), not open(F). &sum{ cost(F) } = 20+F :- open(F). &sum{ cost(F) } = 0 :- f(F), not open(F).
    &minimize{ W*x(C,F) : w(C,F,W); cost(F) : f(F) }. #show open/1.`;
const PROGRAMS_LPX = [
    [linear(20, 20)], [linear(30, 30, '.5'), '0 --improve'], [places(10, 4), '0 --quiet=1 --improve'], [places(8, 3), '0'], [places(6, 3), '0 --fix-costs=400/3'], [places(6, 3), '0 --probe-objective'],
    ['v(1..6). &int{ y(V) : v(V) }. &dom{ 0..9 } = y(V) :- v(V). &sum{ W*y(V) : v(V), W = V*3\\7+2 } <= 41. &sum{ y(V); y(V+1) } <= 7 :- v(V), v(V+1). &maximize{ W*y(V) : v(V), W = V*5\\8+3 }. &show{ y/1 }.', '0 --quiet=1 --improve'],
    ['v(1..5). &dom{ 0..10 } = x(V) :- v(V). big(V) :- &sum{ x(V) } > 5, v(V). &sum{ x(V) : v(V) } = 22.5. &sum{ x(1); -x(2) } != 0. :- #count{ V : big(V) } != 2.', '50'],
];

const run = (program, options = '1') => instance.ccall('run', 'number', ['pointer', 'string', 'pointer'],
    [instance.stringToNewUTF8(program), `${options.includes('--outf') ? '' : JSON_OUTPUT} ${options}`, 0]);

for (const [program, options] of [...PROGRAMS, ...({ dl: PROGRAMS_DL, clingcon: PROGRAMS_CLINGCON, lpx: PROGRAMS_LPX }[theory] ?? [])]) {
    const status = run(program, options);
    // satisfiable, unsatisfiable, all the models found; an objective is an error for --probe-objective
    if (![10, 20, 30].includes(status) && !options?.includes('--probe-objective')) {
        throw new Error(`status ${status} for ${program.slice(0, 200)}`);
    }
}
ERRORS.forEach(program => run(program));
// most programs of recipes are small: the start counts too
for (let i = 0; i < 300; i++) {
    run(`a(${i}). b(X) :- a(X), not c(X). #show b/1.${{ dl: ' &diff{ 0 - x(X) } <= -X :- a(X).', clingcon: ' &sum{ 2*x(X); 1 } >= X :- a(X). &dom{ 0..500 } = x(X) :- a(X).', lpx: ' &sum{ 2*x(X); 1 } >= X :- a(X).' }[theory] ?? ''}`);
}
if (instance.___llvm_profile_write_file() !== 0) {
    throw new Error('cannot write the profile');
}
writeFileSync(output, instance.FS.readFile(`/${instance.FS.readdir('/').find(name => name.endsWith('.profraw'))}`));
