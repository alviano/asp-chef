// Modules loaded at runtime from a CDN, or without type declarations.
declare module 'https://*';
declare module 'billboard.js/dist/billboard.pkgd';

// grammars compiled at build time by pegjs.vite.js
declare module '*.pegjs' {
    const parser: { parse(input: string): any; SyntaxError: any };
    export default parser;
}

// clingo-wasm, loaded from a CDN by the /headless page
interface Window {
    clingo: any;
}
