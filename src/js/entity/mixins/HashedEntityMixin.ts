import { calculateHashFromObject } from "../../utils/hash";
import type { Constructor } from "../../utils/types";
import { InMemoryEntity } from "../in_memory";

// Only calculates a hash: an entity that also stores one (`hash` in its schema) gets the field from
// the generated hashedSchemaMixin, as bankableEntityMixin does.
export type HashedEntity = {
    calculateHash(): string;
    getHashObject?(): object;
};

export type HashedInMemoryEntityConstructor = Constructor<HashedEntity>;

export function hashedEntityMixin<T extends InMemoryEntity>(
    item: T,
): asserts item is T & HashedEntity {
    // @ts-expect-error
    const properties: InMemoryEntity & HashedEntity = {
        /**
         * @summary Calculates hash based on meaningful fields and unit-specific fields. Unit-specific fields are
         *          separated into _typeSpecificHash function which can be overwritten by child classes.
         *          head and next are also important but not considered since they are included in subworkflow hash.
         */
        calculateHash() {
            return calculateHashFromObject(this.getHashObject?.() ?? {});
        },
    };

    Object.defineProperties(item, Object.getOwnPropertyDescriptors(properties));
}
