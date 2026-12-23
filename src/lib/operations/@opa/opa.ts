// no UI: used by the logic of operations (also in Node); the server comes from the context
import {parse_atom} from "$lib/core/atoms";
import type {ServerAccess} from "$lib/core/operation";

export class Opa {
    public static get PREDICATE() {
        return "__opa__";
    }

    public static validate_one_model(input) {
        if (input.length !== 1) {
            throw new Error("Expecting one model, not " + input.length);
        }
    }

    public static encode_program(program, predicate, prefix = "") {
        const encoded_term = btoa(program);
        return parse_atom(`${predicate}(${prefix}"${encoded_term}")`);
    }

    public static async fetch(server: ServerAccess, url, data) {
        const response = await server.fetch(`${server.config.server_url}/opa/${url}`, {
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

}