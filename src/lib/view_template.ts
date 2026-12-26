import { Base64 } from 'js-base64';
import { Utils } from '$lib/utils';

/** What the components showing a template (Markdown, charts...) are given. */
interface TemplateProps {
    part: unknown;
    index: number;
    configuration_atom: { predicate?: string, terms?: { string?: string }[] };
    multistage?: boolean;
}

/**
 * The text in `configuration_atom` (a Base64-encoded string), with its Mustache queries expanded on the atoms of `part`.
 * If the atom has something else the user is told, and the result is undefined. It throws the errors of the queries.
 */
export async function expand_template(operation: string, { part, index, configuration_atom, multistage }: TemplateProps): Promise<string | undefined> {
    const { predicate, terms } = configuration_atom;
    if (terms?.length !== 1) {
        Utils.snackbar(`Unexpected predicate ${predicate}/${terms?.length ?? 0} in #${index + 1}. ${operation}`, { color: 'warning' });
        return undefined;
    }
    if (terms[0].string === undefined) {
        Utils.snackbar(`Unexpected non-string argument in #${index + 1}. ${operation}`, { color: 'warning' });
        return undefined;
    }
    return await Utils.expand_mustache_queries(part, Base64.decode(terms[0].string), index, multistage);
}

/** As `expand_template`, for a text that is a (relaxed) JSON: its value. */
export async function expand_configuration(operation: string, props: TemplateProps) {
    const text = await expand_template(operation, props);
    return text === undefined ? undefined : await Utils.parse_relaxed_json(text);
}
