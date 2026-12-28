// The templates of dumbo-asp that clingo expands (clingo6/templates.cc). Its core templates (@dumbo/...) are in
// clingo6/templates.json, made by clingo6/templates.py: it is downloaded only by programs that name one of them.
import { to_clingo_6 } from './clingo6';

export interface TemplateLibrary {
    /** The version of dumbo-asp. */
    dumbo_asp: string;
    templates: Record<string, { topic: string, documentation: string, example: string, predicates: string[], text: string }>;
}

/** What to know for using a template. */
export interface TemplateDescription {
    name: string;
    documentation: string;
    /** Those that an application can rename, as `name/arity`. */
    predicates: string[];
    program: string;
}

/** The option of a run that gives the program with the rules of its templates, instead of solving it. */
export const EXPAND_TEMPLATES = '--expand-templates';

/** The option of a run that describes the templates defined by the program (TemplateDescription, as JSON). */
export const DESCRIBE_TEMPLATES = '--describe-templates';

/** Neither of them solves the program: they always run here, also with a remote clingo. */
export const only_on_templates = (options: string[]) => options.includes(EXPAND_TEMPLATES) || options.includes(DESCRIBE_TEMPLATES);

/** The core templates of dumbo-asp. */
export async function core_templates(): Promise<TemplateDescription[]> {
    const { templates }: TemplateLibrary = (await import('$lib/clingo6/templates.json')).default;
    return Object.entries(templates).map(([name, { documentation, predicates, text }]) =>
        ({ name, documentation, predicates, program: rules_of(text) })).sort((a, b) => a.name < b.name ? -1 : 1);
}

/** A predicate of a template, or a variable of its constraints. */
export interface TemplatePredicate {
    name: string;
    arity: number;
    kind: 'input' | 'output' | 'variable' | 'other';
    optional?: boolean;
    description: string;
}

/** What the core templates read and define, as they declare it. */
export async function core_interfaces(): Promise<Map<string, { documentation: string, predicates: TemplatePredicate[] }>> {
    const { templates }: TemplateLibrary = (await import('$lib/clingo6/templates.json')).default;
    return new Map(Object.entries(templates).map(([name, { documentation, text }]) => [name, { documentation, predicates:
        Array.from(text.matchAll(/^__(input|output|variable)__\(([\w']+),(\d+)(?:,"((?:[^"\\]|\\.)*)")?(,optional)?\)\.$/gm), ([, kind, name, arity, description = '', optional]) =>
            ({ name, arity: Number(arity), kind: kind as TemplatePredicate['kind'], optional: !!optional, description })) }]));
}

/** Without the facts on the template, written before its rules by clingo6/templates.py. */
const rules_of = (text: string) => text
    .replace(/^(__(template|static_id|shared_costs|theory|input|output|variable)__.*\n)*/, '')
    .replace(/__end__\.\s*$/, '')
    .replaceAll('#program __application_part__.', '#program base.')
    .trim();

/** Has the program templates to expand? As in clingo6/main.cc, what is not a template makes no difference. */
export const has_templates = (program: string) => /__(apply_)?template__/.test(program);

/** The text for clingo of the core templates that the program names. */
export async function templates_for(program: string, load: () => Promise<TemplateLibrary>): Promise<string> {
    if (!has_templates(program) || !program.includes('"@dumbo/')) {
        return '';
    }
    const { templates } = await load();
    // the expansion of each one is complete: it does not need the others
    const names = new Set([...program.matchAll(/"(@dumbo\/[^"\n]*)"/g)].map(([, name]) => name));
    return to_clingo_6([...names].filter(name => Object.hasOwn(templates, name)).map(name => templates[name].text).join('\n'));
}

/** A program written by clingo 6, for a server with clingo 5: `not p(*)` is `not p(_)`. */
export const to_clingo_5 = (program: string) =>
    program.replace(/"(?:\\.|[^"\\])*?"|(?<=[(,;]\s*)\*(?=\s*[),;])/g, text => text === '*' ? '_' : text);
