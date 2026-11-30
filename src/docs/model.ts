/** Shape of `virtual:docs-model` (built by scripts/docs-model.mjs from src/). */

export type PackageId = 'core' | 'game' | 'components' | 'elements';
export type ItemKind = 'entry' | 'base' | 'game' | 'element' | 'component' | 'module';
export type SymbolKind = 'class' | 'interface' | 'type' | 'function' | 'const' | 'enum';
export type MemberKind = 'constructor' | 'property' | 'method' | 'getter' | 'setter';

export interface DocsMember {
    name: string;
    kind: MemberKind;
    visibility?: 'public' | 'protected' | 'private';
    static?: boolean;
    readonly?: boolean;
    abstract?: boolean;
    override?: boolean;
    async?: boolean;
    optional?: boolean;
    /** Class members: `(a: A): R` or `: Type`. */
    signature?: string;
    /** Interface members: the type. */
    type?: string;
    doc: string;
    line: number;
}

export interface DocsSymbol {
    name: string;
    kind: SymbolKind;
    exported: boolean;
    doc: string;
    start: number;
    end: number;
    abstract?: boolean;
    typeParams?: string;
    extends?: { text: string; name: string; typeArgs: string[] } | string[] | null;
    implements?: string[];
    members?: DocsMember[];
    signature?: string;
    type?: string;
}

export interface DocsFile {
    path: string;
    lines: number;
    doc: string;
    imports: string[];
    symbols: DocsSymbol[];
    source: string;
}

export interface DocsItem {
    id: string;
    kind: ItemKind;
    folder: boolean;
    main: string | null;
    description: string;
    classes: string[];
    lines: number;
    files: DocsFile[];
}

export interface DocsPackage {
    id: PackageId;
    kind: string;
    knows: PackageId[];
    npm: string[];
    description: string;
    items: DocsItem[];
}

export interface DocsModel {
    repo: string;
    branch: string;
    builtAt: string;
    packages: DocsPackage[];
}

/** The base class a class extends (null for interfaces / plain classes). */
export function extendsOf(symbol: DocsSymbol): { text: string; name: string; typeArgs: string[] } | null {
    const ext = symbol.extends;
    return ext && !Array.isArray(ext) ? ext : null;
}
