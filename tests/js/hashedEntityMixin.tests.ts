/* eslint-disable no-unused-expressions */
import type { BaseInMemoryEntitySchema } from "@mat3ra/esse/dist/js/types";
import { expect } from "chai";

import { InMemoryEntity } from "../../src/js/entity/in_memory";
import {
    type BankableEntity,
    bankableEntityMixin,
} from "../../src/js/entity/mixins/BankableEntityMixin";
import { type HashedEntity, hashedEntityMixin } from "../../src/js/entity/mixins/HashedEntityMixin";

type NamedSchema = BaseInMemoryEntitySchema & { name: string; hash?: string };

// eslint-disable-next-line @typescript-eslint/no-empty-interface
interface HashableEntity extends HashedEntity {}

class HashableEntity extends InMemoryEntity<NamedSchema> {
    getHashObject() {
        return { name: this.prop("name") };
    }
}

hashedEntityMixin(HashableEntity.prototype);

// eslint-disable-next-line @typescript-eslint/no-empty-interface
interface StoredEntity extends BankableEntity {}

class StoredEntity extends InMemoryEntity<NamedSchema> {}

bankableEntityMixin(StoredEntity.prototype);

/** Reads every enumerable property, own and inherited, as React 19's dev prop diff does. */
function readEveryProperty(entity: object) {
    // eslint-disable-next-line no-restricted-syntax, guard-for-in
    for (const key in entity) {
        // eslint-disable-next-line @typescript-eslint/no-unused-expressions
        (entity as Record<string, unknown>)[key];
    }
}

describe("hashedEntityMixin", () => {
    it("calculates a hash without requiring a stored one", () => {
        const entity = new HashableEntity({ name: "pw_scf" });

        expect(entity.calculateHash()).to.be.a("string").that.is.not.empty;
        expect(() => readEveryProperty(entity)).not.to.throw();
        expect("hash" in entity).to.be.false;
    });
});

describe("bankableEntityMixin", () => {
    it("adds the stored hash field", () => {
        const entity = new StoredEntity({ name: "pw_scf", hash: "abc" });

        expect(entity.hash).to.equal("abc");
        expect(() => new StoredEntity({ name: "pw_scf" }).hash).to.throw();
    });
});
