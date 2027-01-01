/** Every property optional, recursively for plain objects. */
export type DeepPartial<T> = T extends (...args: never[]) => unknown
    ? T
    : T extends readonly unknown[]
      ? T
      : T extends object
        ? { [K in keyof T]?: DeepPartial<T[K]> }
        : T;

function isPlainObject(v: unknown): v is Record<string, unknown> {
    if (v === null || typeof v !== 'object') return false;
    const proto = Object.getPrototypeOf(v);
    return proto === Object.prototype || proto === null;
}

/**
 * Merge settings over defaults. Plain objects merge deeply; arrays, textures,
 * containers and other class instances are replaced. `undefined` keeps the default.
 */
export function mergeConfig<T>(base: T, patch: NoInfer<DeepPartial<T>> | undefined): T {
    if (patch === undefined) return base;
    if (!isPlainObject(base) || !isPlainObject(patch)) return patch as T;
    const out: Record<string, unknown> = { ...base };
    for (const [key, value] of Object.entries(patch)) {
        if (value === undefined) continue;
        out[key] = isPlainObject(out[key]) && isPlainObject(value) ? mergeConfig<unknown>(out[key], value as DeepPartial<unknown>) : value;
    }
    return out as T;
}

/**
 * True when every value of `patch` is already in `base`, so a repeated command (the same text, the same state – some
 * games send them every frame) needs no new drawing. Arrays, and an object that is the very one in `base`, count as
 * changed: they may have been changed in place. An empty patch asks for a new drawing and counts as changed too.
 */
export function changesNothing(base: unknown, patch: unknown): boolean {
    if (!isPlainObject(base) || !isPlainObject(patch) || base === patch) return false;
    const values = Object.entries(patch);
    return values.length > 0 && values.every(([key, value]) => {
        if (value === undefined) return true;
        if (Array.isArray(value)) return false;
        return isPlainObject(value) ? changesNothing(base[key], value) : Object.is(base[key], value);
    });
}
