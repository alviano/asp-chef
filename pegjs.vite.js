// Vite plugin: `import parser from './grammar.pegjs'` gives the parser ({ parse, SyntaxError }) compiled at build
// time, so the app neither ships pegjs nor generates its parsers at startup.
import peg from 'pegjs';

export function pegjs() {
    return {
        name: 'pegjs',
        transform(grammar, id) {
            if (!id.endsWith('.pegjs')) return null;
            // the grammar of Mustache tries again what is not closed: with a cache its time is linear
            const cache = id.endsWith('mustache.pegjs');
            const source = peg.generate(grammar, { output: 'source', format: 'commonjs', cache });
            // the commonjs format assigns module.exports: run it in a function, then export the result as ES module
            return {
                code: `const module = { exports: {} };\n(function (module) {\n${source}\n})(module);\nexport default module.exports;\n`,
                map: null,
            };
        },
    };
}
