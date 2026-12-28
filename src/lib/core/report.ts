// Problems and suggestions, as issues on GitHub: the user completes and sends them there, with their account. No UI.
export const REPOSITORY = 'https://github.com/alviano/asp-chef';

/** GitHub refuses longer addresses (about 8 KB). */
export const LONGEST_ADDRESS = 7000;

export interface Report {
    kind: 'problem' | 'suggestion';
    text: string;
    version: string;
    browser: string;
    recipe?: string;        // its link, only if the user wants
    errors?: string[];
}

const TITLE_LENGTH = 80;

/** The first line, or its beginning. */
export function title_of(text: string): string {
    const line = text.trim().split('\n')[0].trim();
    return line.length <= TITLE_LENGTH ? line : `${line.slice(0, TITLE_LENGTH - 1).replace(/\s+\S*$/, '')}…`;
}

/** A block of code that the text cannot close. */
function fenced(text: string): string {
    const longest = Math.max(2, ...[...text.matchAll(/`+/g)].map(([ticks]) => ticks.length));
    const fence = '`'.repeat(longest + 1);
    return `${fence}\n${text}\n${fence}`;
}

function body_of({kind, text, version, browser, recipe, errors = []}: Report, recipe_text: string | undefined): string {
    return [
        text.trim(),
        ...(errors.length > 0 ? [`**Errors**\n\n${fenced(errors.join('\n'))}`] : []),
        ...(recipe ? [`**Recipe**\n\n${recipe_text ?? recipe}`] : []),
        `---\n${kind === 'problem' ? 'Problem' : 'Suggestion'} from ASP Chef ${version}${kind === 'problem' ? `, ${browser}` : ''}`,
    ].join('\n\n');
}

function address(report: Report, recipe_text?: string): string {
    return `${REPOSITORY}/issues/new?${new URLSearchParams({title: title_of(report.text), body: body_of(report, recipe_text)})}`;
}

/** The page of GitHub with the report; `to_paste` is what does not fit in its address. */
export function report_address(report: Report): {url: string, to_paste?: string} {
    const url = address(report);
    if (url.length <= LONGEST_ADDRESS) {
        return {url};
    }
    if (report.recipe) {
        const shorter = address(report, '(the link is long: paste it here, it is in your clipboard)');
        if (shorter.length <= LONGEST_ADDRESS) {
            return {url: shorter, to_paste: report.recipe};
        }
    }
    const short = {...report, text: `${title_of(report.text)}\n\n(the text is long: paste it here, it is in your clipboard)`, recipe: undefined, errors: undefined};
    return {url: address(short), to_paste: body_of(report, undefined)};
}
