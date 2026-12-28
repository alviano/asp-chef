import {version as name} from "$app/env";

/** The version in package.json, and the commit that the site was built from (see version_name in sveltekit.options.js). */
export const [version, build] = name.split('+');
export const version_text = `Version ${version}, build ${build}`;
