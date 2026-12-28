// What a model can ask to ASP Chef, as the tools of the chat API. In the chat they are texts, as those of the models without tools.
import type {ToolCall} from "./local_assistant_prompt";

const text = (description: string) => ({type: 'string', description});
const texts = (description: string) => ({type: 'array', items: {type: 'string'}, description});
const tool = (name: string, description: string, properties: object) => ({
    type: 'function', function: {name, description, parameters: {type: 'object', properties, required: Object.keys(properties)}},
});

export const TOOLS = [
    tool('read_input', 'Lines of the input of the recipe. The user is asked first.',
        {start: {type: 'integer', description: 'First line, from 1'}, end: {type: 'integer', description: 'Last line'}}),
    tool('read_documentation', 'Documentation of operations of ASP Chef: all those needed at once, up to 8.', {operations: texts('Their exact names')}),
    tool('search_templates', 'Search the templates of dumbo-asp.', {search: text('Words of the problem')}),
    tool('read_templates', 'Predicates and rules of some templates of dumbo-asp.', {names: texts('As "@dumbo/transitive closure"')}),
    tool('run_program', 'Try an ASP program, with facts of an example in it: gives its answer sets, or the errors.', {program: text('The program')}),
    tool('expand_program', 'The rules of an ASP program with its templates expanded.', {program: text('The program')}),
];

/** Those that are of use now. */
export const tools_for = (with_templates: boolean) => TOOLS.filter(({function: {name}}) => with_templates || !/template|expand/.test(name));

const TYPES: Record<string, ToolCall['type']> = {
    read_input: 'input', read_documentation: 'doc', search_templates: 'templates', read_templates: 'template', run_program: 'run', expand_program: 'expand',
};

/** A piece of a call: the arguments arrive in many. */
export interface CallPiece {
    index: number;
    name?: string;
    arguments?: string;
}

/** The calls as the texts that a model without tools writes. */
export function calls_text(pieces: CallPiece[]): string {
    const calls: {name: string, arguments: string}[] = [];
    for (const {index, name, arguments: part} of pieces) {
        const call = calls[index] ??= {name: '', arguments: ''};
        call.name = name || call.name;
        call.arguments += part ?? '';
    }
    return calls.filter(Boolean).flatMap(({name, arguments: json}) => {
        const type = TYPES[name];
        try {
            const values = JSON.parse(json);
            return type === undefined ? [] : type === 'run' || type === 'expand' ? [`\`\`\`${type}\n${values.program}\n\`\`\``]
                : [JSON.stringify({system_call: {type, ...values}}, (_, value) => typeof value === 'string' ? value.replace(/[{}]/g, '') : value)];
        } catch {
            return [];
        }
    }).join('\n');
}

/** A request of the chat, and its answer, as calls of tools and their results. */
export function call_messages(calls: ToolCall[], answer: string, first: number): object[] {
    const items = calls.filter(({type}) => type !== 'operations_list').map(({type, ...values}, i) => ({
        id: `asp${String(first + i).padStart(6, '0')}`,      // some servers want 9 letters or digits
        type: 'function',
        function: {name: Object.keys(TYPES).find(name => TYPES[name] === type), arguments: JSON.stringify(values)},
    }));
    return items.length === 0 ? [] : [
        {role: 'assistant', content: '', tool_calls: items},
        ...items.map(({id}, i) => ({role: 'tool', tool_call_id: id, content: i === 0 ? answer : 'It is in the first result.'})),
    ];
}
