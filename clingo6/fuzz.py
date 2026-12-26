#!/usr/bin/env python3
"""Random programs with decimals for a native clingo with decimals.patch (built by test.sh).

usage: fuzz.py CHECK CLINGO ORIGINAL [--seed N] [--count N] [--jobs N]

  arithmetic  + - * / @round @int and comparisons, against Python's Decimal
  ranges      X = 1.0..1.5, against Python's Decimal
  scaled      programs with aggregates, optimization, recursion...: the same models as ORIGINAL (clingo without patches) on
              the program with its numbers multiplied by a power of ten
  weights     sums and costs, also over 32 bits, against brute force
  programs    a JSON file ([{"program": ..., "options": [...]}, ...], given with --file) without decimals: the same output
              as ORIGINAL

Reports of the sanitizers are errors. The exit code is 1 if something is wrong; the first cases are printed.
"""
import argparse
import collections
import concurrent.futures
import json
import random
import re
import subprocess
import sys
from decimal import ROUND_HALF_UP, Decimal as D, getcontext

RELATIONS = {'<': lambda a, b: a < b, '<=': lambda a, b: a <= b, '>': lambda a, b: a > b, '>=': lambda a, b: a >= b,
             '=': lambda a, b: a == b, '!=': lambda a, b: a != b}


def clingo(binary, program, *options):
    """The JSON of clingo (None if it has none), and its messages."""
    try:
        done = subprocess.run([binary, '--outf=2', *options, '-'], input=program.encode(), capture_output=True, timeout=60)
    except subprocess.TimeoutExpired:
        return None, 'TIMEOUT'
    errors = done.stderr.decode(errors='replace')
    if 'runtime error:' in errors or 'ERROR: AddressSanitizer' in errors:
        return None, 'SANITIZER ' + next(line for line in errors.split('\n') if 'untime error:' in line or 'ERROR: Addr' in line)
    try:
        return json.loads(done.stdout, parse_float=D), errors
    except json.JSONDecodeError:
        return None, errors or f'no output, status {done.returncode}'


def witnesses(result):
    return [witness for call in result['Call'] for witness in call.get('Witnesses', []) if 'Value' in witness]


def show(value, decimal=True):
    if not decimal:
        return str(int(value))
    text = format(value, 'f')
    text = (text if '.' in text else text + '.0').rstrip('0')
    text += '0' if text.endswith('.') else ''
    return '0.0' if D(text) == 0 else text


def rounded(value, digits):
    return value.quantize(D(1).scaleb(-digits), ROUND_HALF_UP)


def arithmetic(args, seed):
    """One program with 2000 pairs of numbers."""
    r = random.Random(seed)

    def number():
        if r.random() < .2:
            return str(r.randint(-1000, 1000))
        digits = r.choice([1, 1, 2, 2, 3, 5, 9, 14])
        return f"{r.choice(['', '', '-'])}{r.randint(0, 10 ** r.randint(1, 18))}.{r.randint(0, 10 ** digits - 1):0{digits}}"

    facts, expected = [], set()
    for i in range(2000):
        x, y = number(), number()
        if D(y) == 0:
            y = '3'
        a, b, decimal = D(x), D(y), '.' in x + y
        quotient = show(rounded(a / b, 10)) if decimal else str(int(a) // int(b))
        results = f"{show(a + b, decimal)},{show(a - b, decimal)},{show(a * b, decimal)},{quotient}"
        results += f",{show(rounded(a, 2), '.' in x)},{int(b)}"
        facts.append(f"n({i},{x},{y}). c({i},({x})+({y}),({x})-({y}),({x})*({y}),({x})/({y}),@round({x},2),@int({y})).")
        expected |= {f'c({i},{results})', f'v({i},{results})', f"{'less' if a < b else 'more' if a > b else 'same'}({i})"}
    result, errors = clingo(args.clingo, '\n'.join(facts) + """
        v(I,X+Y,X-Y,X*Y,X/Y,@round(X,2),@int(Y)) :- n(I,X,Y). less(I) :- n(I,X,Y), X < Y. more(I) :- n(I,X,Y), X > Y.
        same(I) :- n(I,X,Y), X <= Y, X >= Y. #show c/7. #show v/7. #show less/1. #show more/1. #show same/1.""")
    if result is None:
        return 'ERROR', errors[:500]
    wrong = expected ^ set(witnesses(result)[0]['Value'])
    return ('ok', '') if not wrong else ('DIFFERENT', f'{len(wrong)} atoms, e.g. {sorted(wrong)[:4]}')


def ranges(args, seed):
    """One program with 200 ranges, with written ends and with a variable."""
    r = random.Random(seed)
    rules, expected = [], set()
    for i in range(200):
        a, b = r.choice([(0, 1), (0, 2), (1, 0), (1, 1), (2, 1), (1, 2), (4, 4), (2, 0)])
        step = max(a, b)
        low = D(r.randint(-300, 300)).scaleb(-a)
        high = rounded(low + D(r.randint(-3, 25)).scaleb(-step), b)
        rules.append(f'p({i},X) :- X = {low:.{a}f}..{high:.{b}f}. h({i},{high:.{b}f}). q({i},X) :- h({i},H), X = {low:.{step}f}..H.')
        while low <= high:
            expected |= {f'p({i},{show(low)})', f'q({i},{show(low)})'}
            low += D(1).scaleb(-step)
    result, errors = clingo(args.clingo, '\n'.join(rules) + ' #show p/2. #show q/2.')
    if result is None:
        return 'ERROR', errors[:500]
    wrong = expected ^ set(witnesses(result)[0]['Value'])
    return ('ok', '') if not wrong else ('DIFFERENT', f'{len(wrong)} atoms, e.g. {sorted(wrong)[:4]}')


def scaled_program(r):
    """A program with its numbers written <N>, and options."""
    def number(low=-40, high=60):
        return f'<{r.randint(low, high)}>'

    def relation():
        return r.choice(list(RELATIONS))

    n = r.randint(3, 6)
    rules = [f'{{s(1..{n})}}.'] + [f'w({i},{number()}). c({i},{number()}).' for i in range(1, n + 1)]
    rules += r.sample([
        f':- #sum{{W,I : s(I), w(I,W)}} {relation()} {number()}.',
        't(S) :- S = #sum{W,I : s(I), w(I,W)}.',
        'tp(S) :- S = #sum+{W,I : s(I), w(I,W)}.',
        'mx(S) :- S = #max{W,I : s(I), w(I,W)}, s(_).',
        'mn(S) :- S = #min{W : s(I), w(I,W)}, s(_).',
        f'b :- {number(-60, 0)} <= #sum{{W,I : s(I), c(I,W)}} <= {number(0, 80)}.',
        f'g(I,X+Y,X-Y,|X-Y|,-X) :- w(I,X), c(I,Y), s(I), X {relation()} Y.',
        f'k(I,I*X) :- w(I,X), s(I), not X > {number()}.',
        f'r(I) :- s(I). r(I) :- I = 1..{n}, #sum{{W,J : r(J), J != I, w(J,W); {number()},x}} >= {number()}.',
        f'{{u(I,W) : w(I,W), W {relation()} {number()}}} <= 2 :- s(1).',
        f':- not s(1), #sum{{W+C,I : not s(I), w(I,W), c(I,C)}} {relation()} {number()}.',
        'q(W) :- w(_,W), W = #min{X : c(_,X); W}.',
        f'z(X) :- X = ({number()};{number()};{number()}), X {relation()} {number()}, s(2).',
        f'h(I) : w(I,W), W {relation()} {number()} :- s(3).',
    ], r.randint(1, 4))
    options = ['0', '--configuration=' + r.choice(['auto', 'tweety', 'trendy', 'many', 'jumpy'])]
    kind = r.random()
    if kind < .35:
        rules += [r.choice(['#minimize{C@P,I : s(I), c(I,C)}.', '#maximize{C@P,I : s(I), w(I,C)}.', ':~ s(I), c(I,C), w(I,W). [C-W@P,I]'])
                  .replace('@P', f'@{priority}') for priority in range(1, r.randint(2, 3))]
        options += ['--opt-mode=optN'] + r.choice([[], ['--opt-strategy=usc,stratify'], ['--opt-strategy=bb,inc']])
    elif kind < .6:
        options.append('--enum-mode=' + r.choice(['cautious', 'brave']))
    return '\n'.join(rules), options


def scaled(args, seed):
    r = random.Random(seed)
    digits = r.choice([1, 2, 3])
    program, options = scaled_program(r)
    decimals = re.sub(r'<(-?\d+)>', lambda m: f'({D(m[1]).scaleb(-digits):.{digits}f})', program)
    integers = re.sub(r'<(-?\d+)>', r'(\1)', program)

    def summary(result, factor):
        # numbers with a point are multiplied; the others are counters, or numbers of ORIGINAL
        costs = [int(D(cost) * factor) for cost in result['Models'].get('Costs', [])]
        models = witnesses(result)
        if any('enum-mode' in option for option in options):
            models = models[-1:]
        if costs:
            models = [model for model in models if [int(D(cost) * factor) for cost in model['Costs']] == costs]
        atoms = [sorted(re.sub(r'-?\d+\.\d+', lambda m: str(int(D(m[0]) * factor)), atom) for atom in model['Value']) for model in models]
        return result['Result'], costs, sorted({' '.join(model) for model in atoms})

    ours, errors = clingo(args.clingo, decimals, *options)
    theirs, their_errors = clingo(args.original, integers, *options)
    if ours is None or theirs is None:
        return 'ERROR', f'{decimals}\n{options}\n{errors[:300]}\n{their_errors[:300]}'
    ours, theirs = summary(ours, 10 ** digits), summary(theirs, 1)
    return ('ok', '') if ours == theirs else ('DIFFERENT', f'{decimals}\n{options}\n{str(ours)[:400]}\n{str(theirs)[:400]}')


def weights(args, seed):
    r = random.Random(seed)
    n, digits, limit = r.randint(4, 9), r.choice([1, 3, 5]), 10 ** r.choice([1, 3, 5, 7, 9])

    def number():
        return f"{r.choice(['', '', '-'])}{r.randint(0, limit)}.{r.randint(0, 10 ** digits - 1):0{digits}}"

    values, costs = [number() for _ in range(n)], [number() for _ in range(n)]
    relation = r.choice(list(RELATIONS))
    bound = sum((D(value) for value in values if r.random() < .5), D(0))
    program = f'{{s(0..{n - 1})}}. ' + ' '.join(f'w({i},{values[i]}). c({i},{costs[i]}).' for i in range(n))
    program += f' :- not #sum{{W,I : s(I), w(I,W)}} {relation} {show(bound)}. #show s/1.'
    good = {}
    for bits in range(1 << n):
        chosen = [i for i in range(n) if bits >> i & 1]
        if RELATIONS[relation](sum((D(values[i]) for i in chosen), D(0)), bound):
            good[frozenset(f's({i})' for i in chosen)] = sum((D(costs[i]) for i in chosen), D(0))
    result, errors = clingo(args.clingo, program, '0')
    if result is None:
        return 'ERROR', program + '\n' + errors[:500]
    if {frozenset(model['Value']) for model in witnesses(result)} != set(good):
        return 'DIFFERENT', program
    for options in (['bb'], ['usc,stratify'], ['usc,k,stratify', '--opt-usc-shrink=lin'], ['bb,inc']) if good else []:
        result, errors = clingo(args.clingo, program + ' #minimize{C,I : s(I), c(I,C)}.', '0', '--opt-strategy=' + options[0], *options[1:])
        if result is None:
            return 'ERROR', f'{program}\n{options}\n{errors[:500]}'
        if result['Result'] != 'OPTIMUM FOUND' or D(result['Models']['Costs'][0]) != min(good.values()):
            return 'DIFFERENT', f"{program}\n{options}\ncost {result['Models']['Costs']}, it is {min(good.values())}"
    return 'ok', ''


def programs(args, index):
    item = args.programs[index]
    options = [option for option in item.get('options', []) if not option.startswith('--outf')]
    outputs = []
    for binary in (args.clingo, args.original):
        result, errors = clingo(binary, item['program'], *options)
        if errors.startswith(('SANITIZER', 'TIMEOUT')):
            return 'ERROR', f'program {index}: {errors}'
        # other words for numbers, that can be decimals
        errors = errors.replace('integer expected', 'number expected')
        outputs.append([result and [result['Result'], result['Models'].get('Costs'), [model['Value'] for model in witnesses(result)]], errors])
    return ('ok', '') if outputs[0] == outputs[1] else ('DIFFERENT', f'program {index}\n{str(outputs[0])[:400]}\n{str(outputs[1])[:400]}')


def exact():
    """Each thread has its own precision, 28 digits by default."""
    getcontext().prec = 200


def main():
    checks = {'arithmetic': (arithmetic, 10), 'ranges': (ranges, 10), 'scaled': (scaled, 3000), 'weights': (weights, 1000), 'programs': (programs, 0)}
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('check', choices=checks)
    parser.add_argument('clingo')
    parser.add_argument('original')
    parser.add_argument('--seed', type=int, default=0, help='the first seed: other seeds are other programs')
    parser.add_argument('--count', type=int)
    parser.add_argument('--jobs', type=int, default=8)
    parser.add_argument('--file')
    args = parser.parse_args()
    check, count = checks[args.check]
    count = args.count or count
    if check is programs:
        with open(args.file, encoding='utf-8') as file:
            args.programs = json.load(file)
        count = min(args.count or len(args.programs), len(args.programs))
    results, cases = collections.Counter(), []
    with concurrent.futures.ThreadPoolExecutor(args.jobs, initializer=exact) as executor:
        seeds = range(args.seed, args.seed + count)
        for seed, (kind, text) in zip(seeds, executor.map(lambda seed: check(args, seed), seeds)):
            results[kind] += 1
            if kind != 'ok' and len(cases) < 3:
                cases.append(f'--- {kind}, --seed {seed} --count 1\n{text}')
    print(f'{args.check}: {dict(results)}', *cases, sep='\n', flush=True)
    sys.exit(results['ok'] != count)


if __name__ == '__main__':
    main()
