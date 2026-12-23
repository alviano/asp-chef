import {Option, type OperationContext, type Options} from "$lib/core/operation";
import {type Model, parse_atom} from "$lib/core/atoms";

export const operation = '@DTDL/Instances';
export const default_extra_options = {
    predicate_config: Option('__dtdl_azure_config__', 'Predicate to read ADT configuration from', 'predicate_name'),
    predicate_dtdl: Option('__base64__', 'Predicate containing DTDL facts (Base64) produced by @DTDL/Parse', 'predicate_name'),
    predicate_output: Option('dtdl_', 'Output predicate prefix (e.g. dtdl_instance, dtdl_property_value)', 'string'),
    label_predicates: Option('', 'Comma-separated predicates to show as badges (e.g. alert/2, anomaly/1)', 'string'),
    rules: Option('', 'ASP rules that reason over loaded twins (saved with pipeline)', 'textarea'),
};

export const derived_facts_store = new Map(); 

export function set_derived_facts(id, facts) {
    derived_facts_store.set(id, facts);
}

export async function apply(input: Model[], options: Options<typeof default_extra_options>, context: OperationContext): Promise<Model[]> {
    const id = context.id;

    await context.show(input);
    const facts = derived_facts_store.get(id) || [];
    if (facts.length === 0) return input;
    const derived_part = facts.map(f => parse_atom(f));
    return [...input, derived_part];
}
