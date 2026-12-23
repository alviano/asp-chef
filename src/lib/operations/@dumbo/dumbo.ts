// no UI: used by the logic of operations (also in Node); the server comes from the context
import {Base64} from "js-base64";
import {parse_atom} from "$lib/core/atoms";
import type {ServerAccess} from "$lib/core/operation";

export class Dumbo {
    private static __core_templates = null;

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
        const response = await server.fetch(`${server.config.server_url}/dumbo/${url}`, {
            method: "POST",
            mode: "cors",
            credentials: "same-origin",
            headers: new Headers([["Content-Type", "application/json"]]),
            body: JSON.stringify(data),
        });
        const json = await response.json();
        if ("error" in json) {
            throw new Error(json.error);
        }
        return json;
    }

    public static async fetch_core_templates(server: ServerAccess) {
        if (this.__core_templates === null) {
            const templates = new Map();
            const names = await Dumbo.fetch(server, 'template/core-template/', {});
            for (const name of names) {
                const template = await Dumbo.fetch(server, "template/core-template/", {name: name});
                const predicates = template.predicates.map(pred => `\`${pred}\``).join(', ');
                template.documentation = `__Predicates:__ ${predicates}\n\n` + template.documentation.replaceAll('\n', '\n\n').replaceAll('\\n', '\n');
                templates.set(name, template);
            }
            this.__core_templates = templates;
        }
        return [...this.__core_templates.keys()];
    }

    public static core_template_documentation(template: string) {
        try {
            return this.__core_templates.get(template).documentation;
        } catch (e) {
            return "";
        }
    }

    public static core_template_predicates(template: string) {
        try {
            return this.__core_templates.get(template).predicates;
        } catch (e) {
            return [];
        }
    }

    public static core_template_program(template: string) {
        try {
            return this.__core_templates.get(template).program;
        } catch (e) {
            return [];
        }
    }

        public static is_core_template(template: string) {
                return this.__core_templates && this.__core_templates.has(template);
        }
}