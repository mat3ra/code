import { expect } from "chai";

import {
    JsonSchemaValidator,
    jsonSchemaValidator,
} from "../../src/js/validator/JsonSchemaValidator";

const cleanSchema = {
    $id: "test/code-validator-clean",
    type: "object",
    properties: {
        name: { type: "string" },
        slug: { type: "string" },
        description: { type: "string" },
    },
    required: ["name"],
    additionalProperties: false,
};

describe("JsonSchemaValidator.transformErrors", () => {
    it("maps AJV required and format errors to LIVR-style codes", () => {
        const transformed = jsonSchemaValidator.transformErrors([
            {
                instancePath: "",
                schemaPath: "#/required",
                keyword: "required",
                params: { missingProperty: "intent" },
                message: "must have required property 'intent'",
            },
            {
                instancePath: "/user/password",
                schemaPath: "#/properties/user/properties/password/format",
                keyword: "format",
                params: { format: "custom-password" },
                message: 'must match format "custom-password"',
            },
        ] as never);

        expect(transformed).to.deep.equal({
            intent: "REQUIRED",
            user: {
                password: "WRONG_PASSWORD",
            },
        });
    });

    it("maps additionalProperties errors to the offending key, not the parent object", () => {
        const transformed = jsonSchemaValidator.transformErrors([
            {
                instancePath: "/job",
                schemaPath: "#/properties/job/additionalProperties",
                keyword: "additionalProperties",
                params: { additionalProperty: "someExtraField" },
                message: "must NOT have additional properties",
            },
        ] as never);

        expect(transformed).to.deep.equal({
            job: {
                someExtraField: "UNKNOWN_PROPERTY",
            },
        });
    });

    it("leaves out a root error such as a failed root oneOf: it names no field", () => {
        const transformed = jsonSchemaValidator.transformErrors([
            {
                instancePath: "/payload/name",
                schemaPath: "#/oneOf/1/properties/payload/properties/name/type",
                keyword: "type",
                params: { type: "string" },
                message: "must be string",
            },
            {
                instancePath: "",
                schemaPath: "#/oneOf",
                keyword: "oneOf",
                params: { passingSchemas: null },
                message: "must match exactly one schema in oneOf",
            },
        ] as never);

        expect(transformed).to.deep.equal({ payload: { name: "FORMAT_ERROR" } });
    });

    it("reports an unknown tag of a root discriminator at the tag, without throwing", () => {
        const schema = {
            $id: "test/code-validator-root-discriminator",
            type: "object",
            properties: {
                kind: { enum: ["text", "count"] },
                value: {},
            },
            required: ["kind"],
            discriminator: { propertyName: "kind" },
            oneOf: [
                { properties: { kind: { const: "text" }, value: { type: "string" } } },
                { properties: { kind: { const: "count" }, value: { type: "number" } } },
            ],
        };

        const { isValid, errors } = jsonSchemaValidator.validateAndClean(
            { kind: "other", value: 1 },
            schema,
        );

        expect(isValid).to.equal(false);
        expect(errors).to.deep.equal({ kind: "FORMAT_ERROR" });
    });
});

describe("JsonSchemaValidator.validateAndClean", () => {
    it("strips nulls, empty strings, and additional properties by default", () => {
        const data = {
            name: "Si",
            slug: null,
            description: "",
            owner: { _id: "x" },
        };

        const result = jsonSchemaValidator.validateAndClean(data, cleanSchema);

        expect(result.isValid).to.equal(true);
        expect(result.validated).to.deep.equal({ name: "Si" });
    });

    it("keeps empty strings when removeEmptyStrings is false", () => {
        const validator = new JsonSchemaValidator({
            removeNull: true,
            removeEmptyStrings: false,
        });
        const schema = {
            ...cleanSchema,
            $id: "test/code-validator-keep-empty",
        };

        const result = validator.validateAndClean(
            { name: "Si", slug: null, description: "" },
            schema,
        );

        expect(result.isValid).to.equal(true);
        expect(result.validated).to.deep.equal({ name: "Si", description: "" });
    });

    it("leaves null keys for AJV when removeNull is false", () => {
        // AJV coerceTypes may turn null → "" for string fields; the option only skips our pre-strip.
        const validator = new JsonSchemaValidator({
            removeNull: false,
            removeEmptyStrings: true,
        });
        const schema = {
            ...cleanSchema,
            $id: "test/code-validator-keep-null-keys",
        };

        const result = validator.validateAndClean({ name: "Si", slug: null }, schema);

        expect(Object.prototype.hasOwnProperty.call(result.validated, "slug")).to.equal(true);
    });
});

describe("JsonSchemaValidator.validateAndClean: fields the schema does not define", () => {
    const unknown = { junk: 1 };

    function clean(data: object, schema: object) {
        return new JsonSchemaValidator().validateAndClean(data, {
            $id: "test/code-validator-undefined-fields",
            type: "object",
            ...schema,
        });
    }

    it("drops them at every level, in lists too", () => {
        const { isValid, validated } = clean(
            {
                job: { name: "job", ...unknown, compute: { nodes: 1, ...unknown } },
                units: [{ name: "unit", ...unknown }],
            },
            {
                properties: {
                    job: {
                        type: "object",
                        properties: {
                            name: { type: "string" },
                            compute: { type: "object", properties: { nodes: { type: "number" } } },
                        },
                    },
                    units: {
                        type: "array",
                        items: { type: "object", properties: { name: { type: "string" } } },
                    },
                },
            },
        );

        expect(isValid).to.equal(true);
        expect(validated).to.deep.equal({
            job: { name: "job", compute: { nodes: 1 } },
            units: [{ name: "unit" }],
        });
    });

    it("keeps the fields of every allOf branch and drops the rest", () => {
        const { validated } = clean(
            { job: { name: "job", tags: ["a"], ...unknown } },
            {
                properties: {
                    job: {
                        type: "object",
                        allOf: [
                            { properties: { name: { type: "string" } } },
                            { properties: { tags: { type: "array" } } },
                        ],
                    },
                },
            },
        );

        expect(validated).to.deep.equal({ job: { name: "job", tags: ["a"] } });
    });

    it("keeps them where the schema sets additionalProperties, at the root too", () => {
        const data = { name: "a", ...unknown, scope: { global: 1, ...unknown } };
        const { validated } = clean(structuredClone(data), {
            properties: {
                name: { type: "string" },
                scope: {
                    type: "object",
                    properties: { global: { type: "number" } },
                    additionalProperties: { type: "number" },
                },
            },
            additionalProperties: true,
        });

        expect(validated).to.deep.equal(data);
    });

    it("keeps the content of an object whose schema defines no properties", () => {
        const data = { metadata: { any: { thing: 1 } } };
        const { validated } = clean(structuredClone(data), {
            properties: { metadata: { type: "object" } },
        });

        expect(validated).to.deep.equal(data);
    });

    it("drops them in the matching branch of a discriminated union", () => {
        const { isValid, validated } = clean(
            { units: [{ type: "io", source: "s", ...unknown }] },
            {
                properties: {
                    units: {
                        type: "array",
                        items: {
                            type: "object",
                            discriminator: { propertyName: "type" },
                            required: ["type"],
                            oneOf: [
                                { properties: { type: { const: "map" }, input: {} } },
                                { properties: { type: { const: "io" }, source: {} } },
                            ],
                        },
                    },
                },
            },
        );

        expect(isValid).to.equal(true);
        expect(validated).to.deep.equal({ units: [{ type: "io", source: "s" }] });
    });

    it("keeps the fields a union shares with its parent object", () => {
        const data = { unit: { name: "unit", type: "io", source: "s" } };
        const { isValid, validated } = clean(structuredClone(data), {
            properties: {
                unit: {
                    type: "object",
                    properties: { name: { type: "string" } },
                    discriminator: { propertyName: "type" },
                    required: ["type"],
                    oneOf: [
                        { properties: { type: { const: "map" }, input: {} } },
                        { properties: { type: { const: "io" }, source: {} } },
                    ],
                },
            },
        });

        expect(isValid).to.equal(true);
        expect(validated).to.deep.equal(data);
    });

    it("does not let one branch of a plain union drop the fields of another", () => {
        const data = { shape: { max: 2 } };
        const { isValid, validated } = clean(structuredClone(data), {
            properties: {
                shape: {
                    anyOf: [
                        { type: "object", properties: { radius: {} }, required: ["radius"] },
                        { type: "object", properties: { max: {} }, required: ["max"] },
                    ],
                },
            },
        });

        expect(isValid).to.equal(true);
        expect(validated).to.deep.equal(data);
    });
});
