/* eslint-disable no-unused-expressions */
// @ts-nocheck
/* eslint-disable no-unsafe-optional-chaining */
import JSONSchemasInterface from "@mat3ra/esse/dist/js/esse/JSONSchemasInterface";
import allSchemas from "@mat3ra/esse/dist/js/schemas.json";
import { expect } from "chai";

import {
    buildDependencies,
    getSchemaWithDependencies,
    schemaByNamedEntityName,
    typeofSchema,
} from "../../../src/js/utils/schemas";
import {
    EXAMPLE_SCHEMA,
    TREE_ADVANCED,
    TREE_SIMPLE,
    TREE_STATIC_TERMINAL,
    UNEVEN_TREE,
} from "../fixtures/rjsf_schemas";

// RJSF 6 dropped `enumNames`: options are `oneOf` entries with a `const` and a `title`.
const constsOf = (propertySchema) => propertySchema.oneOf.map((option) => option.const);
const titlesOf = (propertySchema) => propertySchema.oneOf.map((option) => option.title);

describe("RJSF schema", () => {
    it("dependencies block can be created from tree", () => {
        const dependencies = buildDependencies([TREE_SIMPLE]);

        const [aCase] = dependencies.dependencies.type.oneOf;
        expect(constsOf(aCase.properties.subtype)).to.have.ordered.members(["b", "c"]);
        expect(titlesOf(aCase.properties.subtype)).to.have.ordered.members(["B", "C"]);
        // RJSF 6 does not guess the type of a `oneOf` select
        expect(aCase.properties.subtype.type).to.be.equal("string");

        const [bCase, cCase] = aCase.dependencies.subtype.oneOf;
        expect(constsOf(bCase.properties.subtype)).to.have.length(1);
        expect(constsOf(bCase.properties.subsubtype)).to.have.ordered.members(["d", "e"]);
        expect(titlesOf(bCase.properties.subsubtype)).to.have.ordered.members(["D", "E"]);
        expect(bCase).to.not.have.property("dependencies");

        expect(constsOf(cCase.properties.subtype)).to.have.length(1);
        expect(constsOf(cCase.properties.subsubtype)).to.have.ordered.members(["f", "g"]);
        expect(titlesOf(cCase.properties.subsubtype)).to.have.ordered.members(["F", "G"]);
        expect(cCase).to.not.have.property("dependencies");
    });

    it("should create static options in dependency block if present in node", () => {
        const dependencies = buildDependencies([TREE_ADVANCED]);

        const [aCase] = dependencies.dependencies.type.oneOf;
        expect(constsOf(aCase.properties.staticA2)).to.have.members([true]);
        expect(titlesOf(aCase.properties.staticA2)).to.have.members(["true"]);
        expect(aCase.properties.staticA2.type).to.be.equal("boolean");

        const [bCase, cCase] = aCase.dependencies.subtype.oneOf;
        expect(bCase.properties).not.to.haveOwnProperty("staticC");

        expect(constsOf(cCase.properties.staticC)).to.have.members(["static_c"]);
        expect(titlesOf(cCase.properties.staticC)).to.have.members(["static_c"]);
    });

    it("should create static options from terminal nodes of dependency tree", () => {
        const dependencies = buildDependencies([TREE_STATIC_TERMINAL]);

        const [typeCase] = dependencies.dependencies.type.oneOf;
        expect(constsOf(typeCase.properties.type)).to.have.members(["a"]);
        expect(constsOf(typeCase.properties.subtype)).to.have.members(["b", "c"]);

        const [bCase, cCase] = typeCase.dependencies.subtype.oneOf;
        expect(constsOf(bCase.properties.subtype)).to.have.members(["b"]);

        expect(constsOf(cCase.properties.subtype)).to.have.members(["c"]);
        expect(constsOf(cCase.properties.subsubtype)).to.have.members(["c1", "c2"]);

        const [c1Case, c2Case] = cCase.dependencies.subsubtype.oneOf;
        expect(c1Case).to.not.be.undefined;
        expect(constsOf(c1Case.properties.subsubtype)).to.have.members(["c1"]);
        expect(constsOf(c1Case.properties.static)).to.have.members([
            "static1",
            "static2",
            "static3",
        ]);

        expect(c2Case).to.not.be.undefined;
        expect(constsOf(c2Case.properties.subsubtype)).to.have.members(["c2"]);
    });

    it("can be created with dependencies from schema", () => {
        const rjsfSchema = getSchemaWithDependencies({
            schema: EXAMPLE_SCHEMA,
            nodes: [TREE_SIMPLE],
        });
        expect(rjsfSchema.type).to.be.eql(EXAMPLE_SCHEMA.type);
        expect(rjsfSchema.properties).to.be.eql(EXAMPLE_SCHEMA.properties);
        expect(rjsfSchema).to.have.property("dependencies");
    });

    it("options with titles can be added to schema properties", () => {
        const rjsfSchema = getSchemaWithDependencies({
            schema: EXAMPLE_SCHEMA,
            nodes: [TREE_SIMPLE],
            modifyProperties: true,
        });
        expect(rjsfSchema.type).to.be.eql(EXAMPLE_SCHEMA.type);
        expect(rjsfSchema.properties.type).to.not.have.property("enum");
        expect(constsOf(rjsfSchema.properties.type)).to.be.eql(["a"]);
        expect(rjsfSchema.properties.type).to.not.have.property("enumNames");
        expect(titlesOf(rjsfSchema.properties.type)).to.be.eql(["A"]);
        expect(rjsfSchema).to.have.property("dependencies");
    });

    it("should correctly create dependencies from an uneven tree", () => {
        const dependencies = buildDependencies([UNEVEN_TREE]);

        const [typeCase] = dependencies.dependencies.type.oneOf;
        expect(constsOf(typeCase.properties.type)).to.have.members(["a"]);
        expect(constsOf(typeCase.properties.subtype)).to.have.members(["b", "c", "d"]);

        const [bCase, cCase, dCase] = typeCase.dependencies.subtype.oneOf;
        expect(constsOf(bCase.properties.subtype)).to.have.members(["b"]);

        expect(constsOf(cCase.properties.subtype)).to.have.members(["c"]);
        expect(constsOf(cCase.properties.subsubtype)).to.have.members(["c1", "c2"]);

        expect(constsOf(dCase.properties.subtype)).to.have.members(["d"]);
        expect(constsOf(dCase.properties.subsubtype)).to.have.members(["d1"]);

        const [xCase] = dCase.dependencies.subsubtype.oneOf;
        expect(constsOf(xCase.properties.subsubtype)).to.have.members(["d1"]);
        expect(constsOf(xCase.properties.propX)).to.have.members(["x"]);
    });
});

describe("Schema utility", () => {
    const schemas = [
        ["string", { type: "string" }],
        ["integer", { type: "integer" }],
        ["number", { type: "number" }],
        ["object", { type: "object" }],
        ["array", { type: "array" }],
    ];
    const objSchemaNoType = { properties: { name: { type: "string" } } };
    const arraySchemaNoType = { items: { type: "number" } };
    it("type can be determined correctly", () => {
        schemas.forEach(([type, schema]) => {
            const currentType = typeofSchema(schema);
            expect(currentType).to.be.equal(type);
        });
        expect(typeofSchema(objSchemaNoType)).to.be.equal("object");
        expect(typeofSchema(arraySchemaNoType)).to.be.equal("array");
    });
    it("schema of a name that ends another schema id is found by its own id", () => {
        JSONSchemasInterface.setSchemas(allSchemas);
        expect(schemaByNamedEntityName("formation_energy").$id).to.be.equal(
            "properties-directory/scalar/formation-energy",
        );
    });
});
