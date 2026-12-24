// Build the site: this app (at /) with the other versions of the app, each from its branch and at its address.
//
//   /      what is in this folder
//   /v1/   branch v1: the app as it was before 2.0, for the recipes made with it
//
// /v2/, the address of the preview of 2.0, redirects to / (netlify.toml): links made there keep working.
//
// Usage: node scripts/build-site.mjs           (then: node scripts/serve-build.mjs)
// VERSIONS_FROM is the repository to take the branches from (default: GitHub). A failure of any version stops the build,
// and the site stays as it was.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const VERSIONS = ['v1'];
const REPOSITORY = process.env.VERSIONS_FROM ?? 'https://github.com/alviano/asp-chef.git';
const here = resolve(import.meta.dirname, '..');

function run(command, args, options = {}) {
    execFileSync(command, args, { stdio: 'inherit', cwd: here, ...options });
}

function build_version(name, folder) {
    run('git', ['clone', '--quiet', '--depth', '1', '--branch', name, REPOSITORY, folder]);
    const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: folder, encoding: 'utf8' }).trim();
    console.log(`\n/${name}/ from branch ${name} (${commit})`);

    const lockfile = path => readFileSync(join(path, 'package-lock.json'), 'utf8');
    if (lockfile(folder) === lockfile(here)) {
        symlinkSync(join(here, 'node_modules'), join(folder, 'node_modules'), 'junction');  // the same packages
    } else {
        run('npm', ['ci', '--no-audit', '--no-fund'], { cwd: folder });
    }
    run('npm', ['run', 'build'], { cwd: folder, env: { ...process.env, BASE_PATH: `/${name}`, VITE_ALL_VERSIONS: 'true' } });
    if (!readFileSync(join(folder, 'build/index.html'), 'utf8').includes(`/${name}/_app/`)) {
        throw new Error(`branch ${name} was not built for the address /${name}/`);
    }
}

run('npm', ['run', 'build'], { env: { ...process.env, VITE_ALL_VERSIONS: 'true' } });
for (const name of VERSIONS) {
    const target = join(here, 'build', name);
    if (existsSync(target)) {
        throw new Error(`the app has files in ${name}/, the address of a version`);
    }
    const folder = mkdtempSync(join(tmpdir(), `asp-chef-${name}-`));
    try {
        build_version(name, folder);
        cpSync(join(folder, 'build'), target, { recursive: true });
    } finally {
        rmSync(folder, { recursive: true, force: true });
    }
}
