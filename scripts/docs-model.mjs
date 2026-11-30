/**
 * Reads src/ with the TypeScript compiler API and builds the model the docs site shows:
 * packages → items (an element, a component, a game, a core module) → files → symbols → members,
 * plus every file's source code.
 *
 * Used by vite.config.ts as the virtual modules `virtual:docs-model` (the code) and `virtual:docs-guide` (docs/*.md).
 * `ts` is passed in (the `typescript` package), so this file has no dependencies of its own.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/** Top → bottom: each package may use only the ones below it. */
export const PACKAGES = [
    { id: 'core', kind: 'module', knows: ['game', 'components', 'elements'], npm: ['всичко'] },
    { id: 'game', kind: 'game', knows: ['components'], npm: ['rxjs', 'xstate'] },
    { id: 'components', kind: 'component', knows: ['elements'], npm: ['pixi.js', 'rxjs'] },
    { id: 'elements', kind: 'element', knows: [], npm: ['pixi.js', 'rxjs'] },
];

export function buildDocsModel(ts, root) {
    const srcDir = join(root, 'src');
    const packages = PACKAGES.map((pkg) => {
        const pkgDir = join(srcDir, pkg.id);
        const items = new Map();
        for (const file of listTs(pkgDir)) {
            const path = toPosix(relative(srcDir, file));
            const parts = toPosix(relative(pkgDir, file)).split('/');
            const itemId = parts.length === 1 ? parts[0].replace(/\.ts$/, '') : parts[0];
            if (!items.has(itemId)) items.set(itemId, { id: itemId, kind: itemKind(pkg, itemId, parts.length > 1), folder: parts.length > 1, files: [] });
            items.get(itemId).files.push(readFile(ts, file, path));
        }
        const list = [...items.values()].map(finishItem).sort(byItemOrder);
        const entry = list.find((i) => i.id === 'index');
        return { ...pkg, description: entry?.files[0]?.doc ?? '', items: list };
    });
    return { repo: 'martinBrankov/Card-games', branch: 'main', builtAt: new Date().toISOString(), packages };
}

// ---------------------------------------------------------------- files

function listTs(dir) {
    return readdirSync(dir)
        .sort()
        .flatMap((name) => {
            const p = join(dir, name);
            if (statSync(p).isDirectory()) return listTs(p);
            return name.endsWith('.ts') && !name.endsWith('.d.ts') ? [p] : [];
        });
}

const toPosix = (p) => p.split(sep).join('/');

function readFile(ts, file, path) {
    const source = readFileSync(file, 'utf8');
    const sf = ts.createSourceFile(path, source, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
    const symbols = sf.statements.flatMap((node) => symbolsOf(ts, sf, node));
    const imports = sf.statements.filter((n) => ts.isImportDeclaration(n) || (ts.isExportDeclaration(n) && n.moduleSpecifier)).map((n) => n.moduleSpecifier.text);
    return { path, lines: source.split('\n').length, doc: fileDoc(ts, sf), imports: [...new Set(imports)], symbols, source };
}

/** A /** comment at the very top that isn't attached to the first declaration. */
function fileDoc(ts, sf) {
    const first = sf.statements[0];
    if (!first) return '';
    const ranges = ts.getLeadingCommentRanges(sf.text, first.pos) ?? [];
    const docs = ranges.filter((r) => sf.text.startsWith('/**', r.pos));
    if (docs.length < 2 && !ts.isImportDeclaration(first) && !ts.isExportDeclaration(first)) return '';
    return docs.length ? cleanDoc(sf.text.slice(docs[0].pos, docs[0].end)) : '';
}

// ---------------------------------------------------------------- symbols

function symbolsOf(ts, sf, node) {
    const base = (name, kind) => ({
        name,
        kind,
        exported: hasModifier(ts, node, ts.SyntaxKind.ExportKeyword),
        doc: docOf(ts, sf, node),
        start: lineOf(sf, docStart(ts, sf, node)),
        end: lineOf(sf, node.end),
    });

    if (ts.isClassDeclaration(node) && node.name) {
        return [
            {
                ...base(node.name.text, 'class'),
                abstract: hasModifier(ts, node, ts.SyntaxKind.AbstractKeyword),
                typeParams: textOf(sf, node.typeParameters),
                ...heritage(ts, sf, node),
                members: node.members.map((m) => classMember(ts, sf, m)).filter(Boolean),
            },
        ];
    }
    if (ts.isInterfaceDeclaration(node)) {
        return [
            {
                ...base(node.name.text, 'interface'),
                typeParams: textOf(sf, node.typeParameters),
                extends: (node.heritageClauses ?? []).flatMap((h) => h.types.map((t) => squash(t.getText(sf)))),
                members: node.members.map((m) => interfaceMember(ts, sf, m)).filter(Boolean),
            },
        ];
    }
    if (ts.isTypeAliasDeclaration(node)) {
        return [{ ...base(node.name.text, 'type'), typeParams: textOf(sf, node.typeParameters), type: shorten(squash(node.type.getText(sf)), 400) }];
    }
    if (ts.isFunctionDeclaration(node) && node.name) {
        return [{ ...base(node.name.text, 'function'), signature: signatureOf(sf, node) }];
    }
    if (ts.isEnumDeclaration(node)) {
        return [{ ...base(node.name.text, 'enum'), members: node.members.map((m) => ({ name: m.name.getText(sf), kind: 'property', doc: docOf(ts, sf, m), line: lineOf(sf, m.getStart(sf)) })) }];
    }
    if (ts.isVariableStatement(node) && hasModifier(ts, node, ts.SyntaxKind.ExportKeyword)) {
        return node.declarationList.declarations
            .filter((d) => ts.isIdentifier(d.name))
            .map((d) => ({ ...base(d.name.text, 'const'), type: d.type ? squash(d.type.getText(sf)) : shorten(squash(d.initializer?.getText(sf) ?? ''), 120) }));
    }
    return [];
}

function heritage(ts, sf, node) {
    let extendsClause = null;
    const implementsList = [];
    for (const clause of node.heritageClauses ?? []) {
        for (const type of clause.types) {
            if (clause.token === ts.SyntaxKind.ExtendsKeyword) {
                extendsClause = { text: squash(type.getText(sf)), name: type.expression.getText(sf), typeArgs: (type.typeArguments ?? []).map((a) => squash(a.getText(sf))) };
            } else implementsList.push(squash(type.getText(sf)));
        }
    }
    return { extends: extendsClause, implements: implementsList };
}

function classMember(ts, sf, m) {
    const name = ts.isConstructorDeclaration(m) ? 'constructor' : m.name?.getText(sf);
    if (!name) return null;
    const kind = ts.isConstructorDeclaration(m)
        ? 'constructor'
        : ts.isMethodDeclaration(m)
          ? 'method'
          : ts.isGetAccessorDeclaration(m)
            ? 'getter'
            : ts.isSetAccessorDeclaration(m)
              ? 'setter'
              : ts.isPropertyDeclaration(m)
                ? 'property'
                : null;
    if (!kind) return null;
    const flag = (k) => hasModifier(ts, m, k);
    const visibility = name.startsWith('#') || flag(ts.SyntaxKind.PrivateKeyword) ? 'private' : flag(ts.SyntaxKind.ProtectedKeyword) ? 'protected' : 'public';
    const signature =
        kind === 'property' ? (m.type ? `: ${squash(m.type.getText(sf))}` : m.initializer ? ` = ${shorten(squash(m.initializer.getText(sf)), 60)}` : '') : signatureOf(sf, m);
    const parameterProperties =
        kind === 'constructor'
            ? m.parameters
                  .filter((p) => (ts.getModifiers?.(p) ?? p.modifiers ?? []).length > 0)
                  .map((p) => ({ name: p.name.getText(sf), kind: 'property', visibility: paramVisibility(ts, p), readonly: hasModifier(ts, p, ts.SyntaxKind.ReadonlyKeyword), signature: p.type ? `: ${squash(p.type.getText(sf))}` : '', doc: '', line: lineOf(sf, p.getStart(sf)) }))
            : [];
    const member = {
        name,
        kind,
        visibility,
        static: flag(ts.SyntaxKind.StaticKeyword),
        readonly: flag(ts.SyntaxKind.ReadonlyKeyword),
        abstract: flag(ts.SyntaxKind.AbstractKeyword),
        override: flag(ts.SyntaxKind.OverrideKeyword),
        async: flag(ts.SyntaxKind.AsyncKeyword),
        signature,
        doc: docOf(ts, sf, m),
        line: lineOf(sf, m.getStart(sf)),
    };
    return parameterProperties.length ? [member, ...parameterProperties] : member;
}

function paramVisibility(ts, p) {
    if (hasModifier(ts, p, ts.SyntaxKind.PrivateKeyword)) return 'private';
    if (hasModifier(ts, p, ts.SyntaxKind.ProtectedKeyword)) return 'protected';
    return 'public';
}

function interfaceMember(ts, sf, m) {
    if (!m.name) return null;
    const optional = Boolean(m.questionToken);
    const type = ts.isPropertySignature(m) ? squash(m.type?.getText(sf) ?? 'unknown') : ts.isMethodSignature(m) ? signatureOf(sf, m) : '';
    return { name: m.name.getText(sf), kind: ts.isMethodSignature(m) ? 'method' : 'property', optional, type, doc: docOf(ts, sf, m), line: lineOf(sf, m.getStart(sf)) };
}

// ---------------------------------------------------------------- items

function itemKind(pkg, id, folder) {
    if (id === 'index') return 'entry';
    if (id === 'base') return 'base';
    if (pkg.id === 'game') return folder ? 'game' : 'base';
    return pkg.kind;
}

function finishItem(item) {
    for (const file of item.files) file.symbols = file.symbols.map((s) => (s.members ? { ...s, members: s.members.flat() } : s));
    const symbols = item.files.flatMap((f) => f.symbols);
    const classes = symbols.filter((s) => s.kind === 'class');
    const main =
        classes.find((s) => s.name === item.id) ??
        (item.kind === 'game' ? classes.find((s) => s.extends?.name === 'Game') : undefined) ??
        classes.find((s) => s.exported) ??
        symbols.find((s) => s.doc);
    const description = main?.doc || item.files[0]?.doc || '';
    return {
        ...item,
        main: main?.name ?? null,
        description,
        classes: symbols.filter((s) => s.kind === 'class').map((s) => s.name),
        lines: item.files.reduce((sum, f) => sum + f.lines, 0),
    };
}

const KIND_ORDER = ['entry', 'base', 'game', 'element', 'component', 'module'];

function byItemOrder(a, b) {
    return KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.id.localeCompare(b.id);
}

// ---------------------------------------------------------------- helpers

function hasModifier(ts, node, kind) {
    const mods = ts.canHaveModifiers?.(node) ? ts.getModifiers(node) : node.modifiers;
    return (mods ?? []).some((m) => m.kind === kind);
}

/** Start of the node including its JSDoc (so the code view shows the comment too). */
function docStart(ts, sf, node) {
    const ranges = (ts.getLeadingCommentRanges(sf.text, node.pos) ?? []).filter((r) => sf.text.startsWith('/**', r.pos));
    return ranges.length ? ranges[ranges.length - 1].pos : node.getStart(sf);
}

function docOf(ts, sf, node) {
    const ranges = (ts.getLeadingCommentRanges(sf.text, node.pos) ?? []).filter((r) => sf.text.startsWith('/**', r.pos));
    const last = ranges[ranges.length - 1];
    return last ? cleanDoc(sf.text.slice(last.pos, last.end)) : '';
}

function cleanDoc(raw) {
    return raw
        .replace(/^\/\*\*\s?/, '')
        .replace(/\s*\*\/$/, '')
        .split('\n')
        .map((line) => line.replace(/^\s*\* ?/, ''))
        .join('\n')
        .trim();
}

function signatureOf(sf, node) {
    const params = node.parameters.map((p) => squash(p.getText(sf))).join(', ');
    const type = node.type ? `: ${squash(node.type.getText(sf))}` : '';
    const typeParams = node.typeParameters ? `<${node.typeParameters.map((t) => squash(t.getText(sf))).join(', ')}>` : '';
    return `${typeParams}(${params})${type}`;
}

function textOf(sf, list) {
    return list ? `<${list.map((t) => squash(t.getText(sf))).join(', ')}>` : '';
}

const lineOf = (sf, pos) => sf.getLineAndCharacterOfPosition(pos).line + 1;
const squash = (text) => text.replace(/\s+/g, ' ').trim();
const shorten = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

// ---------------------------------------------------------------- the guide (docs/*.md)

/**
 * The written guide for the docs site (`virtual:docs-guide`): docs/README.md first, then the
 * pages in the order it links them, then any other docs/*.md.
 */
export function buildDocsGuide(root) {
    const dir = join(root, 'docs');
    if (!existsSync(dir)) return { pages: [] };
    const files = readdirSync(dir).filter((name) => name.endsWith('.md'));
    const index = files.includes('README.md') ? readFileSync(join(dir, 'README.md'), 'utf8') : '';
    const linked = [...index.matchAll(/\]\(([\w-]+\.md)\)/g)].map((m) => m[1]).filter((name, i, all) => files.includes(name) && all.indexOf(name) === i);
    const order = ['README.md', ...linked, ...files.filter((name) => name !== 'README.md' && !linked.includes(name)).sort()].filter((name) => files.includes(name));
    const pages = order.map((file) => {
        const markdown = readFileSync(join(dir, file), 'utf8');
        const title = /^# (.+)$/m.exec(markdown)?.[1] ?? file;
        return { slug: file === 'README.md' ? 'index' : file.replace(/\.md$/, ''), file: `docs/${file}`, title, markdown };
    });
    return { pages };
}
