// no UI: used by the logic of operations (also in Node); the server comes from the context
import {Base64} from "js-base64";
import {decode_content, type Model, parse_atom} from "$lib/core/atoms";
import type {OperationContext, ServerAccess} from "$lib/core/operation";
import type {TemplateDescription} from "$lib/core/templates";
import {ask_server} from "$lib/core/ask_server";

export class Dumbo {
    public static get PREDICATE() {
        return "__dumbo__";
    }

    public static validate_one_model(input) {
        if (input.length !== 1) {
            throw new Error("Expecting one model, not " + input.length);
        }
    }

    public static encode_program(program, predicate, prefix = "") {
        const encoded_term = Base64.encode(program);
        return parse_atom(`${predicate}(${prefix}"${encoded_term}")`);
    }

    public static async fetch(server: ServerAccess, url, data) {
        return await ask_server(server, `${server.config.server_url}/dumbo/${url}`, data);
    }

    /** The text to show for a template: its predicates, and its documentation. */
    public static template_documentation({documentation, predicates}: TemplateDescription) {
        return `__Predicates:__ ${predicates.map(predicate => `\`${predicate}\``).join(', ')}\n\n` +
            documentation.replaceAll('\n', '\n\n').replaceAll('\\n', '\n');
    }

    /** The templates defined in the encoded content of the atoms of a predicate; the same content can be in many models. */
    public static async custom_templates(clingo: OperationContext['clingo'], input: Model[], predicate: string): Promise<TemplateDescription[]> {
        const programs = new Set(!predicate ? [] : input.flatMap(part =>
            part.filter(atom => atom.predicate === predicate).map(atom => decode_content(atom))));
        return programs.size > 0 ? await clingo.describe_templates([...programs].join('\n')) : [];
    }
}
