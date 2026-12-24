import { address_of_link } from '$lib/core/versions';

/**
 * Open the link of this page with the version of the app made for its recipe, if it is not this one. Returns whether the
 * browser is leaving. Only in the site, which has all the versions (scripts/build-site.mjs sets VITE_ALL_VERSIONS):
 * elsewhere this app opens old recipes by migrating them, and refuses newer ones.
 */
export function leave_for_other_version(page: string): boolean {
    const address = import.meta.env.VITE_ALL_VERSIONS === 'true' ? address_of_link(location.hash) : undefined;
    if (address === undefined) {
        return false;
    }
    location.replace(`${address}${page}${location.hash}`);
    return true;
}
