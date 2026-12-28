// @vitest-environment node
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

it('has the engines and the profile of the present sources of clingo6/ (if not, run clingo6/build.sh)', () => {
    const files = readFileSync('clingo6/clingo.sha256', 'utf8').split('\n').filter(line => line && !line.startsWith('#'))
        .map(line => line.split(/ [ *]/) as [string, string]);
    expect(files.map(([, name]) => name)).toEqual(expect.arrayContaining(
        ['build.sh', 'decimals.patch', 'clingo-dl.patch', 'clingcon.patch', 'clingo-lpx.patch', 'clingo.profdata', ...['clingo', 'clingo64', 'clingo-dl', 'clingo-dl64', 'clingcon', 'clingcon64', 'clingo-lpx', 'clingo-lpx64'].map(name => `../src/lib/clingo6/${name}.wasm`)]));
    const changed = files.filter(([sum, name]) =>
        createHash('sha256').update(readFileSync(resolve('clingo6', name))).digest('hex') !== sum);
    expect(changed.map(([, name]) => name)).toEqual([]);
});
