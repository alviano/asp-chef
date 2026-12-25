// The checks of @DTDL/Generate, answered by clingo: on what a LLM extracted from a description, and on a DTDL document
import { lua_lib } from '$lib/core/helpers';
import { DTDL } from './dtdl';

export const VIOLATED = 'The structure violates some constraints: every sensor needs a telemetry, and every relationship must target one of the interfaces';

/** The program checking the interfaces extracted from a description (no model if they violate the constraints). */
export function constraint_program(extracted: { interfaces: any[] }): string {
    const str = (value: unknown) => `"${DTDL.escapeString(String(value ?? ''))}"`;
    const facts: string[] = [];
    for (const iface of extracted.interfaces) {
        const name = str(iface.name);
        facts.push(`proposed_interface(${name}, ${str(String(iface.type ?? 'interface').toLowerCase())}).`);
        iface.telemetries?.forEach((tel) => facts.push(`proposed_telemetry(${name}, ${str(tel.name)}, ${str(tel.schema)}).`));
        iface.relationships?.forEach((rel) => facts.push(`proposed_relationship(${name}, ${str(rel.name)}, ${str(rel.target)}).`));
    }
    return `${lua_lib()}
${facts.join('\n')}
#defined proposed_telemetry/3.
#defined proposed_relationship/3.

:- proposed_interface(I, "sensor"), not proposed_telemetry(I, _, _).
:- proposed_relationship(_, _, I), not proposed_interface(I, _).

warning_no_relationships(I) :- proposed_interface(I, "controller"), not proposed_relationship(I, _, _).
suggest_telemetry(I, "lastUpdateTime", "dateTime") :- proposed_interface(I, "sensor").
suggest_telemetry(I, "status", "string") :- proposed_interface(I, _).
needs_unit(I, "temperature") :- proposed_telemetry(I, "temperature", "double").
dtmi_id(I, @string_concat("dtmi:custom:", I, ";1")) :- proposed_interface(I, _).

#show suggest_telemetry/3.
#show needs_unit/2.
#show dtmi_id/2.
#show warning_no_relationships/1.
`;
}

/** The answer to `constraint_program`, as text for the user and the LLM. */
export function describe_constraints(models: string[][]): string {
    if (models.length === 0) return VIOLATED;
    const LABELS = {
        suggest_telemetry: 'Consider adding telemetry',
        needs_unit: 'Missing unit annotation',
        dtmi_id: 'Generated ID',
        warning_no_relationships: 'Controller without relationships',
    };
    return models[0].map((atom) => `${LABELS[atom.split('(')[0]]}: ${atom}`).join('\n') || 'All constraints satisfied';
}

/** The program computing the percentage of interfaces with a display name and a description. */
export function quality_program(facts: string): string {
    return `${facts}
#defined displayName/2.
#defined description/2.
complete(I) :- interface(I), displayName(I, _), description(I, _).
completeness_score(100 * Complete / Total) :-
    Total = #count{I : interface(I)}, Total > 0, Complete = #count{I : complete(I)}.
#show completeness_score/1.
`;
}

export function quality_score(models: string[][]): number | null {
    const match = models[0]?.join(' ').match(/completeness_score\((\d+)\)/);
    return match ? Number(match[1]) : null;
}
