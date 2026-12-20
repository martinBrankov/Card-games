interface ImportMetaEnv { readonly DEV: boolean; readonly PROD: boolean; readonly MODE: string; }
interface ImportMeta { readonly env: ImportMetaEnv; }
declare module '*.css';
declare module '*.png' { const url: string; export default url; }
declare module '*?raw' { const text: string; export default text; }
declare module '*?inline' { const css: string; export default css; }
