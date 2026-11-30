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
