import { parse_relaxed_json } from '$lib/core/helpers';

export class DTDL {
    public static escapeString(str: string) {
        return str.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/"/g, '\\"');
    }

    private static mapLocalizableStringProperty(
        id: string,
        name: string,
        value: string | Record<string, string>,
        res: string[]
    ) {
        const the_value = typeof value === 'string' ? value : value['en'] ?? Object.values(value)[0] ?? ''; // English, if given
        res.push(`${name}(${id}, "${DTDL.escapeString(the_value)}").`);
    }

    private static schemaId(schema: any, ownerId?: string, name?: string) {
        if (typeof schema === 'string') {
            return `"${schema}"`;
        }
        if (schema['@id']) {
            return `"${schema['@id']}"`;
        }
        // names are constants (as they always were), but a capitalized name would be a variable
        return `(${ownerId}, ${/^[A-Z]/.test(name) ? `"${name}"` : name})`;
    }

    private static unit_name(unit: any): string {
        return DTDL.escapeString(typeof unit === 'string' ? unit : String(unit['@id'] ?? unit.name ?? JSON.stringify(unit)));
    }

    private static mapMetadata(obj: any, id: string, res: string[]) {
        if (obj.comment) {
            res.push(`comment(${id}, "${DTDL.escapeString(obj['comment'])}").`);
        }
        if (obj.description) {
            this.mapLocalizableStringProperty(id, 'description', obj['description'], res);
        }
        if (obj.displayName) {
            this.mapLocalizableStringProperty(id, 'displayName', obj['displayName'], res);
        }
    }

    private static processSchema(id: string, schema: any, res: string[]) {
        if (typeof schema === 'string') {
            return;
        }

        switch (schema['@type']) {
            case 'Array': {
                const elemSchemaId = this.schemaId(schema.elementSchema, id, 'element');
                res.push(`array(${id}, ${elemSchemaId}).`);
                this.mapMetadata(schema, id, res);
                DTDL.processSchema(elemSchemaId, schema.elementSchema, res);
                break;
            }

            case 'Enum': {
                const valueSchemaId = this.schemaId(schema.valueSchema, id, 'value');
                res.push(`enum(${id}, ${valueSchemaId}).`);
                this.mapMetadata(schema, id, res);
                DTDL.processSchema(valueSchemaId, schema.valueSchema, res);

                if (schema.enumValues?.length) {
                    schema.enumValues.forEach((value) => {
                        const enumVal =
                            typeof value.enumValue === 'string'
                                ? `"${DTDL.escapeString(value.enumValue)}"`
                                : value.enumValue;

                        res.push(`enum_value(${id}, "${value.name}", ${enumVal}).`);
                    });
                }
                break;
            }

            case 'Map': {
                // const mapKeySchemaId = this.schemaId(schema.mapKey.schema, id, 'key')   // must be string, let's skip it
                const mapValueSchemaId = this.schemaId(schema.mapValue.schema, id, 'value');
                // res.push(`map(${id}, ${mapKeySchemaId}, ${mapValueSchemaId}).`);
                res.push(`map(${id}, ${mapValueSchemaId}).`);
                this.mapMetadata(schema, id, res);
                // DTDL.processSchema(mapKeySchemaId, schema.mapKey.schema, res);   // must be string
                DTDL.processSchema(mapValueSchemaId, schema.mapValue.schema, res);
                break;
            }

            case 'Object':
                res.push(`object(${id}).`);
                this.mapMetadata(schema, id, res);

                if (schema.fields?.length) {
                    schema.fields.forEach((field) => {
                        const fieldSchemaId = this.schemaId(field.schema, id, field.name);
                        res.push(`has_field(${id}, "${field.name}", ${fieldSchemaId}).`);
                        this.mapMetadata(field, `(${id}, "${field.name}")`, res);     // not of the object
                        DTDL.processSchema(fieldSchemaId, field.schema, res);
                    });
                }
                break;
        }
    }

    private static processProperty(ownerId: string, property: any, res: string[]) {
        const schemaId = this.schemaId(property.schema, ownerId, property.name);
        const id = `(${ownerId}, "${property.name}")`;
        res.push(`has_property(${ownerId}, "${property.name}", ${id}).`);
        res.push(`property(${id}).`);
        res.push(`schema(${id}, ${schemaId}).`);

        if (property['@id']) {
            res.push(`id(${id}, "${property['@id']}").`);
        }

        this.mapMetadata(property, id, res);

        if (property.writable) {
            res.push(`writable(${id}).`);
        }

        if (Array.isArray(property['@type']) && property['@type'].length > 1) {
            res.push(`semantic_type(${id}, "${property['@type'][1]}").`);
        }

        if (property.unit) {
            res.push(`unit(${id}, "${this.unit_name(property.unit)}").`);
        }

        DTDL.processSchema(schemaId, property.schema, res);
    }

    private static processTelemetry(ownerId: string, telemetry: any, res: string[]) {
        const schemaId = this.schemaId(telemetry.schema, ownerId, telemetry.name);
        const id = `(${ownerId}, "${telemetry.name}")`;
        res.push(`has_telemetry(${ownerId}, "${telemetry.name}", ${id}).`);
        res.push(`telemetry(${id}).`);
        res.push(`schema(${id}, ${schemaId}).`);
        this.mapMetadata(telemetry, id, res);

        if (Array.isArray(telemetry['@type']) && telemetry['@type'].length > 1) {
            res.push(`semantic_type(${id}, "${telemetry['@type'][1]}").`);
        }

        if (telemetry.unit) {
            res.push(`unit(${id}, "${this.unit_name(telemetry.unit)}").`);
        }

        DTDL.processSchema(schemaId, telemetry.schema, res);
    }

    private static processRelationship(ownerId: string, relationship: any, res: string[]) {
        const id = `(${ownerId}, "${relationship.name}")`;
        res.push(`has_relationship(${ownerId}, "${relationship.name}", ${id}).`);
        res.push(`relationship(${id}).`);
        this.mapMetadata(relationship, id, res);

        if (relationship.minMultiplicity !== undefined) {
            res.push(`minMultiplicity(${id}, ${relationship.minMultiplicity}).`);
        }

        if (relationship.maxMultiplicity !== undefined) {
            res.push(`maxMultiplicity(${id}, ${relationship.maxMultiplicity}).`);
        }

        if (relationship.target) {
            res.push(`target(${id}, "${relationship.target}").`);
        }

        if (relationship.writable) {
            res.push(`writable(${id}).`);
        }

        if (relationship.properties?.length) {
            relationship.properties.forEach((prop) => {
                this.processProperty(id, prop, res);
            });
        }
    }

    private static processCommand(ownerId: string, command: any, res: string[]) {
        const id = `(${ownerId}, "${command.name}")`;
        res.push(`has_command(${ownerId}, "${command.name}", ${id}).`);
        res.push(`command(${id}).`);
        this.mapMetadata(command, id, res);

        if (command.request) {
            const reqSchemaId = this.schemaId(
                command.request.schema,
                ownerId,
                command.request.name
            );
            res.push(`command_request(${id}, ${reqSchemaId}).`);

            if (command.request.nullable) {
                res.push(`nullable_command_request(${id}).`);
            }

            DTDL.processSchema(reqSchemaId, command.request.schema, res);
        }

        if (command.response) {
            const respSchemaId = this.schemaId(
                command.response.schema,
                ownerId,
                command.response.name
            );
            res.push(`command_response(${id}, ${respSchemaId}).`);

            if (command.response.nullable) {
                res.push(`nullable_command_response(${id}).`);
            }
            DTDL.processSchema(respSchemaId, command.response.schema, res);
        }
    }

    private static processComponent(ownerId: string, component: any, res: string[]) {
        const id = `(${ownerId}, "${component.name}")`;
        const schemaId = this.schemaId(component.schema, id, component.name);
        res.push(`has_component(${ownerId}, "${component.name}", ${id}).`);
        res.push(`component(${id}).`);
        res.push(`schema(${id}, ${schemaId}).`);
        this.mapMetadata(component, id, res);

        this.processSchema(schemaId, component.schema, res);
    }

    private static processInterface(iface: any, res: string[]) {
        if (iface['@type'] !== 'Interface') {
            throw new Error(`Expecting @type Interface, got ${iface['@type']} instead.`);
        }

        const id = `"${iface['@id']}"`;
        res.push(`interface(${id}).`);
        this.mapMetadata(iface, id, res);

        if (iface.contents?.length) {
            const names = new Set<string>();
            iface.contents.forEach((content) => {
                const contentType = Array.isArray(content['@type'])
                    ? content['@type'][0]
                    : content['@type'];
                // the id of a content is its name: the facts of contents with the same name are not distinguishable
                const kind_and_name = `"${contentType}", "${content.name}"`;
                if (names.has(kind_and_name)) {
                    res.push(`duplicate_name(${id}, ${kind_and_name}).`);
                }
                names.add(kind_and_name);
                switch (contentType) {
                    case 'Property':
                        DTDL.processProperty(id, content, res);
                        break;
                    case 'Telemetry':
                        DTDL.processTelemetry(id, content, res);
                        break;
                    case 'Relationship':
                        DTDL.processRelationship(id, content, res);
                        break;
                    case 'Command':
                        DTDL.processCommand(id, content, res);
                        break;
                    case 'Component':
                        DTDL.processComponent(id, content, res);
                        break;
                    default:
                        throw new Error(`Unknown content of @type ${content['@type']}.`);
                }
            });
        }

        if (iface.extends) {
            const extendsList = Array.isArray(iface.extends) ? iface.extends : [iface.extends];
            extendsList.forEach((ext) => {
                res.push(`extends(${id}, "${ext}").`);
            });
        }

        if (iface.schemas?.length) {
            iface.schemas.forEach((schema) => this.processSchema(this.schemaId(schema), schema, res));
        }
    }

    private static async validateDtdl(dtdlDocument: object) {
        // ajv is loaded when a DTDL document is validated, not when the app starts
        const [{ default: Ajv }, { default: addFormats }, { default: dtdlSchema }] = await Promise.all([import('ajv'), import('ajv-formats'), import('./res/dtdl.v4.schema.min.json')]);
        const ajv: any = new Ajv({ allErrors: true, strict: false })     // strict is on the style of the schema, not on the document;
        addFormats(ajv);

        const validator: any = ajv.compile(dtdlSchema);

        if (Array.isArray(dtdlDocument)) {
            for (const iface of dtdlDocument) {
                if (!validator(iface)) {
                    break;
                }
            }
        } else {
            validator(dtdlDocument);
        }

        if (validator.errors) {
            throw new Error(JSON.stringify(validator.errors));
        }
    }

    public static async parser(dtdlInput: string, prefix: string) {
        const dtdl = await parse_relaxed_json(dtdlInput);
        await DTDL.validateDtdl(dtdl);

        const res = [];

        const context = Array.isArray(dtdl) ? dtdl[0]?.['@context'] : dtdl['@context'];
        if (Array.isArray(context) && context.length > 1) {
            context.slice(1).forEach((ext) => {
                res.push(`context_extension("${ext}").`);
            });
        }

        if (Array.isArray(dtdl)) {
            dtdl.forEach((iface) => DTDL.processInterface(iface, res));
        } else {
            DTDL.processInterface(dtdl, res);
        }

        return res.map((fact) => `${prefix}${fact}`).join('\n');
    }
}
