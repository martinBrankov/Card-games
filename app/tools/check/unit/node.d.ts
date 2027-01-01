/** The little of Node the unit tests use, for the typecheck (`@types/node` is not among the app's packages). */
declare module 'node:test' {
    export interface TestContext {
        after(fn: () => void): void;
    }
    type Fn = (t: TestContext) => unknown;
    export function test(name: string, fn: Fn): Promise<void>;
    export function describe(name: string, fn: () => void): void;
    export function before(fn: () => unknown): void;
    export function beforeEach(fn: () => unknown): void;
    export function afterEach(fn: () => unknown): void;
    export function after(fn: () => unknown): void;
}
declare module 'node:assert/strict' {
    type Expected = RegExp | object | ((error: Error) => boolean) | (new (...args: never[]) => Error);
    interface Assert {
        ok(value: unknown, message?: string): asserts value;
        equal(actual: unknown, expected: unknown, message?: string): void;
        notEqual(actual: unknown, expected: unknown, message?: string): void;
        deepEqual(actual: unknown, expected: unknown, message?: string): void;
        match(actual: string, expected: RegExp, message?: string): void;
        throws(fn: () => unknown, expected?: Expected): void;
        doesNotThrow(fn: () => unknown, message?: string): void;
        rejects(promise: Promise<unknown>, expected?: Expected): Promise<void>;
    }
    const assert: Assert;
    export default assert;
}
declare module 'node:fs' {
    interface Bytes extends Uint8Array {
        toString(encoding: string, from?: number, to?: number): string;
        subarray(from: number, to?: number): Bytes;
        readUInt32LE(at: number): number;
    }
    export function readFileSync(file: string): Bytes;
    export function readFileSync(file: string, encoding: 'utf8'): string;
    export function writeFileSync(file: string, text: string): void;
    export function mkdirSync(dir: string, options: { recursive: true }): void;
    export function mkdtempSync(prefix: string): string;
    export function rmSync(path: string, options: { recursive: true }): void;
    export function existsSync(file: string): boolean;
    export function readdirSync(dir: string): string[];
    export function readdirSync(dir: string, options: { withFileTypes: true }): { name: string; isDirectory(): boolean }[];
}
declare module 'node:crypto' {
    export function createHash(kind: 'sha256'): { update(data: ArrayLike<number>): { digest(encoding: 'hex'): string } };
}
declare module 'node:fs/promises' {
    export function readFile(file: string): Promise<Uint8Array<ArrayBuffer>>;
}
declare module '*/pack-files.mjs' {
    export function packFiles(game: { id: string; defaultPack: string; packFiles?: string[] }, packs: string): { files: string[]; manifests: Record<string, { assets: Record<string, string> }> };
}
declare module '*/keep-old.mjs' {
    export function keepOld(site: string, live: string, options?: { now?: number; keep?: number; limit?: number; get?: typeof fetch }): Promise<void>;
}
declare module 'node:os' {
    export function tmpdir(): string;
}
declare module 'node:path' {
    export function join(...parts: string[]): string;
    export function normalize(path: string): string;
}
declare const process: { getActiveResourcesInfo(): string[] };
declare const Buffer: { from(text: string, encoding: string): { toString(encoding: string): string } };
