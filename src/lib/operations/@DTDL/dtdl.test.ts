// @vitest-environment node
// The facts of DTDL documents and twins are read by the real clingo: they must be valid ASP
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { Base64 } from 'js-base64';
import { node_clingo_run, type NodeClingoRun } from '$lib/node/runner';
import { models, options_of, strings, test_context } from '$lib/core/testing';
import { DTDL } from './dtdl';
import { constraint_program, describe_constraints, quality_program, quality_score, VIOLATED } from './generated';
import debug_program from './res/debug.lp?raw';
import { ignores_decimals, read_config, rules_program, twins_to_facts } from './instances';
import * as config from './Config.logic';
import * as generate from './Generate.logic';
import * as instances from './Instances.logic';
import * as parse from './Parse.logic';
import * as query from './Query.logic';

let clingo_run: NodeClingoRun;
beforeAll(async () => {
    vi.stubGlobal('fetch', async () => new Response(readFileSync('static/schema/dtdl.v4.schema.min.json', 'utf8')));
    clingo_run = await node_clingo_run();
}, 60000);
afterAll(() => { vi.unstubAllGlobals(); });

const A = '"dtmi:ex:A;1"', S = '"dtmi:ex:S;1"';
const the_interface = (values: object) => ({ '@context': 'dtmi:dtdl:context;4', '@id': 'dtmi:ex:A;1', '@type': 'Interface', ...values });
const content = (...contents: object[]) => the_interface({ contents });
const property = (values: object = {}) => ({ '@type': 'Property', name: 'speed', schema: 'double', ...values });
const object = { '@type': 'Object', fields: [{ name: 'x', schema: 'double' }] };

/** The atoms of the program, computed by clingo. */
async function atoms(program: string): Promise<string[]> {
    const result = await clingo_run(program, 1);
    expect(result.Result, `${result.Error}\n${program}`).toBe('SATISFIABLE');
    return result.Call[0].Witnesses[0].Value;
}
const facts = async (document: object, prefix = '') => atoms(await DTDL.parser(JSON.stringify(document), prefix));

describe('DTDL parser', () => {
    it('maps interfaces and properties', async () => {
        const id = `(${A},"speed")`;
        expect((await facts({
            ...content(property({ '@type': ['Property', 'Velocity'], unit: 'metrePerSecond', writable: true, displayName: 'The speed' })),
            '@context': ['dtmi:dtdl:context;4', 'dtmi:dtdl:extension:quantitativeTypes;2'], extends: 'dtmi:ex:B;1',
        })).sort()).toEqual([
            'context_extension("dtmi:dtdl:extension:quantitativeTypes;2")', `displayName(${id},"The speed")`,
            `extends(${A},"dtmi:ex:B;1")`, `has_property(${A},"speed",${id})`, `interface(${A})`, `property(${id})`,
            `schema(${id},"double")`, `semantic_type(${id},"Velocity")`, `unit(${id},"metrePerSecond")`, `writable(${id})`,
        ]);
    });

    it('maps telemetry, relationships, commands and components', async () => {
        const res = await facts(content(
            { '@type': 'Telemetry', name: 'temp', schema: 'double' },
            { '@type': 'Relationship', name: 'rooms', target: 'dtmi:ex:Room;1', maxMultiplicity: 5, properties: [property({ name: 'since' })] },
            { '@type': 'Command', name: 'reboot', request: { name: 'delay', schema: 'integer' }, response: { name: 'ok', schema: 'boolean' } },
            { '@type': 'Component', name: 'camera', schema: 'dtmi:ex:Camera;1' },
        ));
        expect(res).toEqual(expect.arrayContaining([
            `has_telemetry(${A},"temp",(${A},"temp"))`, `target((${A},"rooms"),"dtmi:ex:Room;1")`, `maxMultiplicity((${A},"rooms"),5)`,
            `has_property((${A},"rooms"),"since",((${A},"rooms"),"since"))`, `command_request((${A},"reboot"),"integer")`,
            `command_response((${A},"reboot"),"boolean")`, `schema((${A},"camera"),"dtmi:ex:Camera;1")`,
        ]));
    });

    it('maps arrays, maps and enumerations', async () => {
        const res = await facts(content(
            property({ name: 'list', schema: { '@type': 'Array', elementSchema: 'double' } }),
            property({ name: 'dict', schema: { '@type': 'Map', mapKey: { name: 'k', schema: 'string' }, mapValue: { name: 'v', schema: 'integer' } } }),
            property({ name: 'state', schema: { '@type': 'Enum', valueSchema: 'integer', enumValues: [{ name: 'on', enumValue: 1 }] } }),
        ));
        expect(res).toEqual(expect.arrayContaining([
            `array((${A},list),"double")`, `map((${A},dict),"integer")`, `enum((${A},state),"integer")`, `enum_value((${A},state),"on",1)`,
        ]));
    });

    it('capitalized names are not variables, and the others are constants', async () => {
        const res = await facts(content(property({ name: 'Speed', schema: object }), property({ schema: object })));
        expect(res).toEqual(expect.arrayContaining([
            `schema((${A},"Speed"),(${A},"Speed"))`, `has_field((${A},"Speed"),"x","double")`, `schema((${A},"speed"),(${A},speed))`,
        ]));
    });

    it('schemas with an ID can be joined with their use', async () => {
        expect(await facts(content(property({ schema: { '@id': 'dtmi:ex:S;1', ...object } }))))
            .toEqual(expect.arrayContaining([`schema((${A},"speed"),${S})`, `object(${S})`, `has_field(${S},"x","double")`]));
        expect(await facts({ ...content(property({ schema: 'dtmi:ex:S;1' })), schemas: [{ '@id': 'dtmi:ex:S;1', ...object }] }))
            .toEqual(expect.arrayContaining([`schema((${A},"speed"),${S})`, `object(${S})`, `has_field(${S},"x","double")`]));
    });

    it('texts can contain quotes, backslashes and new lines, in any language', async () => {
        const res = await facts(content(property({ description: 'a "b"\nC:\\dir\\', displayName: { it: 'Velocità' } })));
        expect(res).toEqual(expect.arrayContaining([
            `description((${A},"speed"),"a \\"b\\"\\nC:\\\\dir\\\\")`, `displayName((${A},"speed"),"Velocità")`,
        ]));
        expect(await facts(content(property({ displayName: { it: 'Velocità', en: 'Speed' } }))))
            .toContain(`displayName((${A},"speed"),"Speed")`);
    });

    it('reads lists of interfaces, and adds the prefix', async () => {
        const res = await facts([content(property()), { ...content(), '@id': 'dtmi:ex:B;1' }], 'my_');
        expect(res).toEqual(expect.arrayContaining([`my_interface(${A})`, 'my_interface("dtmi:ex:B;1")']));
    });

    it('refuses invalid documents', async () => {
        await expect(DTDL.parser('{"@type": "Interface"}', '')).rejects.toThrow('required');
        await expect(DTDL.parser('{', '')).rejects.toThrow();
    });
});

describe('DTDL operations', () => {
    it('Parse replaces the document with its facts, and reports errors', async () => {
        const input = models(['a', `__base64__("${Base64.encode(JSON.stringify(content(property())))}")`]);
        const [[a, encoded]] = await parse.apply(input, options_of(parse.default_extra_options), test_context());
        expect(a.str).toBe('a');
        expect(Base64.decode(encoded.terms[0].string)).toContain(`interface(${A}).`);

        const context = test_context();
        await parse.apply(models([`__base64__("${Base64.encode('{')}")`]), options_of(parse.default_extra_options), context);
        expect(context.errors).toHaveLength(1);
    });

    it('Instances reads the facts of Config', async () => {
        const output = await config.apply(models(['a']), options_of(config.default_extra_options,
            { endpoint: 'https://x.digitaltwins.azure.net', model_filter: 'dtmi:ex:A;1' }), test_context());
        expect(read_config(output, options_of(config.default_extra_options).predicate as string)).toEqual(
            { endpoint: 'https://x.digitaltwins.azure.net', api_version: '2023-10-31', model_filter: 'dtmi:ex:A;1' });
        expect(read_config(undefined, 'p').endpoint).toBe('');
        expect(read_config(models(['p(endpoint)', 'p(endpoint, 1)', 'p(other, "x")', 'q(endpoint, "x")']), 'p').endpoint).toBe('');
    });

    it('Instances adds the derived facts as a model', async () => {
        const run = () => instances.apply(models(['a']), options_of(instances.default_extra_options), test_context());
        expect(strings(await run())).toEqual([['a']]);
        instances.set_derived_facts('test-ingredient', ['alert("t")']);
        expect(strings(await run())).toEqual([['a'], ['alert("t")']]);
        instances.derived_facts_store.clear();
    });

    it('Generate adds the document, and Query removes the question', async () => {
        const output = await generate.apply(models(['a'], ['b']), options_of(generate.default_extra_options, { dtdl: '{}' }), test_context());
        expect(strings(output)).toEqual([['a', '__base64__("e30=")'], ['b', '__base64__("e30=")']]);
        expect(strings(await query.apply(output, options_of(query.default_extra_options), test_context()))).toEqual([['a'], ['b']]);
        expect(await query.apply(output, options_of(query.default_extra_options, { echo: true }), test_context())).toBe(output);
    });
});

describe('the facts of twins', () => {
    it('are valid ASP, without metadata and nested values', async () => {
        const twin = { $dtId: 'a "1"', $etag: 'x', $metadata: { $model: 'dtmi:ex:A;1' }, temp: 21, on: true, note: 'two\nlines \\', nested: { x: 1 } };
        const relationship = { $sourceId: 'a "1"', $relationshipName: 'in', $targetId: 'b' };
        expect((await atoms(twins_to_facts([twin], [relationship, { $sourceId: 'a' }], 'dtdl_'))).sort()).toEqual([
            `dtdl_instance("a \\"1\\"",${A})`, 'dtdl_property_value("a \\"1\\"","note","two\\nlines \\\\")',
            'dtdl_property_value("a \\"1\\"","on",true)', 'dtdl_property_value("a \\"1\\"","temp",21)',
            'dtdl_relationship("a \\"1\\"","in","b")',
        ]);
    });

    it('can have decimals and large numbers, compared by @expr and @exprf', async () => {
        const temperatures = { cold: 21.5, freezing: -3.5, tiny: 1e-7, integer: 21, hot: 26.5, hot_integer: 30, huge: 3e9 };
        const facts = twins_to_facts(Object.entries(temperatures).map(([id, temp]) => ({ $dtId: id, temp })), [], '');
        expect(facts).toContain('property_value("cold", "temp", real("21.5")).');
        expect(facts).toContain('property_value("integer", "temp", 21).');
        expect(facts).toContain('property_value("huge", "temp", real("3000000000")).');
        for (const condition of ['@expr(V, " > 25") = true', '@exprf("%f > 25", V) = true']) {
            const rules = `alert(T) :- property_value(T, "temp", V), ${condition}. #show alert/1.`;
            expect((await atoms(rules_program(facts, rules))).sort()).toEqual(['alert("hot")', 'alert("hot_integer")', 'alert("huge")']);
            expect(ignores_decimals(facts, rules)).toBe(false);
        }
    });

    it('with decimals need @expr in the rules', () => {
        const facts = (temp: unknown) => twins_to_facts([{ $dtId: 'a', temp }], [], 'dtdl_');
        const rules = 'alert(T) :- dtdl_property_value(T, "temp", V), V > 25.';
        expect(ignores_decimals(facts(21.5), rules)).toBe(true);
        expect(ignores_decimals(facts(21), rules)).toBe(false);
        expect(ignores_decimals(facts('real("21.5")'), rules)).toBe(false);
        expect(ignores_decimals(facts(21.5), '')).toBe(false);
        expect(rules_program(facts(21), rules)).not.toContain('#script');
    });
});

describe('@DTDL/Debug', () => {
    const errors = async (...contents: object[]) =>
        (await atoms(`${await DTDL.parser(JSON.stringify(content(...contents)), '')}\n${debug_program}`)).filter(atom => atom.startsWith('__debug__("duplicate'));
    const target = { target: 'dtmi:ex:A;1' };

    it.each([['Property', { schema: 'double' }], ['Telemetry', { schema: 'double' }], ['Relationship', target], ['Command', {}]])('finds the repeated names of %s', async (type, values) => {
        const named = (name: string) => ({ '@type': type, name, ...values });
        expect(await errors(named('x'), named('y'))).toEqual([]);
        expect(await errors(named('x'), named('x'), named('x'))).toEqual([`__debug__("duplicate_${type.toLowerCase()}_name",${A},"x")`]);
    });
});

describe('the checks of @DTDL/Generate', () => {
    const check = async (...interfaces: object[]) => {
        const result = await clingo_run(constraint_program({ interfaces }), 1);
        expect(result.Error).toBeUndefined();
        return describe_constraints((result.Call[0].Witnesses ?? []).map(witness => witness.Value));
    };
    const sensor = { name: 'Thermo "1"', type: 'Sensor', telemetries: [{ name: 'temperature', schema: 'double' }] };

    it('describe the suggestions', async () => {
        const text = await check(sensor, { name: 'Hub', type: 'controller' }, { name: 'Other' });
        expect(text).toContain('Missing unit annotation: needs_unit("Thermo \\"1\\"","temperature")');
        expect(text).toContain('Generated ID: dtmi_id("Hub","dtmi:custom:Hub;1")');
        expect(text).toContain('Controller without relationships: warning_no_relationships("Hub")');
    });

    it('find violations', async () => {
        expect(await check({ name: 'S', type: 'sensor' })).toBe(VIOLATED);
        expect(await check(sensor, { name: 'H', relationships: [{ name: 'r', target: 'Missing' }] })).toBe(VIOLATED);
        expect(await check({ name: 'H', relationships: [{ name: 'r', target: 'H' }] })).not.toBe(VIOLATED);
    });

    it('score the documents', async () => {
        const score = async (document: object) => quality_score([await atoms(quality_program(await DTDL.parser(JSON.stringify(document), '')))]);
        const complete = the_interface({ displayName: 'A', description: 'The A' });
        expect(await score(complete)).toBe(100);
        expect(await score([complete, { ...the_interface({ displayName: 'B' }), '@id': 'dtmi:ex:B;1' }])).toBe(50);
        expect(await score(the_interface({}))).toBe(0);
    });
});
