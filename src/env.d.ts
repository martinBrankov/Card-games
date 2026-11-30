/** Build id injected by vite.config.ts ("dev" on the dev server). */
declare const __APP_VERSION__: string;
/** ISO time of the build. */
declare const __APP_BUILT_AT__: string;

/** The code model for the docs site, generated from src/ by scripts/docs-model.mjs. */
declare module 'virtual:docs-model' {
    const model: unknown;
    export default model;
}
