/** Typed key for a dependency in the Injector. */
export class Token<T> {
    declare readonly __type?: T;
    constructor(readonly name: string) {}
    toString(): string {
        return `Token(${this.name})`;
    }
}
