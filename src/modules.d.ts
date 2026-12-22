// Modules loaded at runtime from a CDN, or without type declarations.
declare module 'https://*';
declare module 'billboard.js/dist/billboard.pkgd';

// clingo-wasm, loaded from a CDN by the /headless page
interface Window {
    clingo: any;
}
