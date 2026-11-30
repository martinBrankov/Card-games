import { PACKAGE_COLORS } from '../diagram';
import { docHtml, escapeHtml, h, summary } from '../dom';
import { highlightLines } from '../highlight';
import { showcaseUrl } from '../links';
import { extendsOf, type DocsFile, type DocsItem, type DocsMember, type DocsModel, type DocsPackage, type DocsSymbol, type ItemKind } from '../model';

/**
 * Levels 1–4 of the explorer:
 *   #/packages                          all packages (+ search)
 *   #/packages/<pkg>                    the items of a package
 *   #/packages/<pkg>/<item>             files and classes of an item (three layers, game parts)
 *   #/packages/<pkg>/<item>/<symbol>    one class / interface: members + code
 *   #/packages/<pkg>/<item>/file/<name> a whole file
 */

const KIND_LABELS: Record<ItemKind, string> = {
    entry: 'вход',
    base: 'основа',
    game: 'игра',
    element: 'елемент',
    component: 'компонент',
    module: 'модул',
};

const PACKAGE_TITLES: Record<string, string> = {
    core: 'Ядро: сглобява и стартира всичко',
    game: 'Игри: компоненти + state machine',
    components: 'Компоненти: елементи с обща логика',
    elements: 'Елементи: най-малките частици',
};

/** Classes with the three layers, and what each type argument means. */
const LAYERED_BASES = ['Element', 'Control', 'Component', 'Game'];

interface Location {
    pkg: DocsPackage;
    item: DocsItem;
    file: DocsFile;
    symbol: DocsSymbol;
}

/** Look-ups over the whole model, built once. */
export class DocsIndex {
    readonly symbols = new Map<string, Location>();
    readonly fileItems = new Map<string, { pkg: DocsPackage; item: DocsItem; file: DocsFile }>();
    private readonly typePattern: RegExp | null;

    constructor(readonly model: DocsModel) {
        for (const pkg of model.packages) {
            for (const item of pkg.items) {
                for (const file of item.files) {
                    this.fileItems.set(file.path, { pkg, item, file });
                    for (const symbol of file.symbols) {
                        const exportedType = symbol.exported && ['class', 'interface', 'type', 'enum'].includes(symbol.kind);
                        if (exportedType && !this.symbols.has(symbol.name)) this.symbols.set(symbol.name, { pkg, item, file, symbol });
                    }
                }
            }
        }
        const names = [...this.symbols.keys()].sort((a, b) => b.length - a.length);
        this.typePattern = names.length ? new RegExp(`\\b(${names.join('|')})\\b`, 'g') : null;
    }

    /** Escaped text with known type names turned into links. */
    linkTypes(text: string): string {
        const safe = escapeHtml(text);
        if (!this.typePattern) return safe;
        return safe.replace(this.typePattern, (name) => `<a href="${this.symbolHref(name)}">${name}</a>`);
    }

    symbolHref(name: string): string {
        const at = this.symbols.get(name);
        return at ? `#/packages/${at.pkg.id}/${at.item.id}/${at.symbol.name}` : '#/packages';
    }

    /** Items whose files this item imports (inside src/). */
    dependencies(item: DocsItem): DocsItem[] {
        const found = new Map<string, DocsItem>();
        for (const file of item.files) {
            for (const spec of file.imports) {
                const target = this.resolve(file.path, spec);
                if (target && target.item !== item) found.set(`${target.pkg.id}/${target.item.id}`, target.item);
            }
        }
        return [...found.values()];
    }

    /** Items that import this item. */
    usedBy(item: DocsItem): DocsItem[] {
        const users = new Map<string, DocsItem>();
        for (const { item: other, file } of this.fileItems.values()) {
            if (other === item) continue;
            if (file.imports.some((spec) => this.resolve(file.path, spec)?.item === item)) users.set(other.id + file.path.split('/')[0], other);
        }
        return [...users.values()];
    }

    packageOf(item: DocsItem): DocsPackage {
        return this.model.packages.find((p) => p.items.includes(item))!;
    }

    private resolve(from: string, spec: string) {
        if (!spec.startsWith('.')) return null;
        const parts = from.split('/').slice(0, -1);
        for (const segment of spec.split('/')) {
            if (segment === '..') parts.pop();
            else if (segment !== '.') parts.push(segment);
        }
        const base = parts.join('/');
        return this.fileItems.get(`${base}.ts`) ?? this.fileItems.get(`${base}/index.ts`) ?? null;
    }
}

// ---------------------------------------------------------------- level 1: packages

export function packagesView(index: DocsIndex): HTMLElement {
    const results = h('div', { class: 'search-results' });
    const search = h('input', {
        class: 'search',
        type: 'search',
        placeholder: 'Търси клас, интерфейс, функция…',
        oninput: (e: Event) => showResults(index, (e.target as HTMLInputElement).value, results),
    });
    return h(
        'div',
        { class: 'view' },
        crumbs([['Пакети', null]]),
        h('h1', {}, 'Пакети'),
        h('p', { class: 'lead' }, 'Отгоре надолу: всеки пакет знае само за пакетите под него. Избери пакет, после елемент, компонент или игра, после клас.'),
        search,
        results,
        h('div', { class: 'grid' }, ...index.model.packages.map((pkg) => packageCard(pkg))),
        h('p', { class: 'muted small' }, `Генерирано от кода при build · ${new Date(index.model.builtAt).toLocaleString('bg-BG')}`),
    );
}

function packageCard(pkg: DocsPackage): HTMLElement {
    const classes = pkg.items.reduce((n, i) => n + i.classes.length, 0);
    const lines = pkg.items.reduce((n, i) => n + i.lines, 0);
    return h(
        'a',
        { class: 'card pkg-card', href: `#/packages/${pkg.id}`, style: `--pkg:${PACKAGE_COLORS[pkg.id]}` },
        h('div', { class: 'pkg-name' }, pkg.id),
        h('div', { class: 'pkg-title' }, PACKAGE_TITLES[pkg.id] ?? ''),
        h('p', { class: 'muted' }, summary(pkg.description)),
        h(
            'div',
            { class: 'chips' },
            chip(pkg.knows.length ? `знае за: ${pkg.knows.join(', ')}` : 'не знае за никого'),
            chip(`npm: ${pkg.npm.join(', ')}`),
        ),
        h('div', { class: 'stats' }, `${pkg.items.length} части · ${classes} класа · ${lines.toLocaleString('bg-BG')} реда`),
    );
}

function showResults(index: DocsIndex, query: string, into: HTMLElement): void {
    const q = query.trim().toLowerCase();
    into.replaceChildren();
    if (q.length < 2) return;
    const hits = [...index.symbols.values()].filter((at) => at.symbol.name.toLowerCase().includes(q)).slice(0, 30);
    if (!hits.length) return void into.append(h('p', { class: 'muted' }, 'Няма резултати.'));
    into.append(
        ...hits.map((at) =>
            h(
                'a',
                { class: 'row-link', href: `#/packages/${at.pkg.id}/${at.item.id}/${at.symbol.name}` },
                kindTag(at.symbol.kind),
                h('strong', {}, at.symbol.name),
                h('span', { class: 'muted' }, ` ${at.pkg.id} › ${at.item.id}`),
            ),
        ),
    );
}

// ---------------------------------------------------------------- level 2: one package

export function packageView(pkg: DocsPackage): HTMLElement {
    const groups = new Map<ItemKind, DocsItem[]>();
    for (const item of pkg.items) groups.set(item.kind, [...(groups.get(item.kind) ?? []), item]);
    return h(
        'div',
        { class: 'view', style: `--pkg:${PACKAGE_COLORS[pkg.id]}` },
        crumbs([['Пакети', '#/packages'], [pkg.id, null]]),
        h('h1', { class: 'pkg-heading' }, pkg.id),
        h('div', { class: 'doc', html: docHtml(pkg.description) }),
        h('div', { class: 'chips' }, chip(pkg.knows.length ? `знае за: ${pkg.knows.join(', ')}` : 'не знае за никого'), chip(`npm: ${pkg.npm.join(', ')}`)),
        ...[...groups.entries()].map(([kind, items]) =>
            h('section', {}, h('h2', {}, groupTitle(kind, items.length)), h('div', { class: 'grid' }, ...items.map((item) => itemCard(pkg, item)))),
        ),
    );
}

function groupTitle(kind: ItemKind, count: number): string {
    const titles: Record<ItemKind, string> = { entry: 'Входна точка', base: 'Основа', game: 'Игри', element: 'Елементи', component: 'Компоненти', module: 'Модули' };
    return `${titles[kind]} · ${count}`;
}

function itemCard(pkg: DocsPackage, item: DocsItem): HTMLElement {
    return h(
        'a',
        { class: 'card item-card', href: `#/packages/${pkg.id}/${item.id}` },
        h('div', { class: 'item-head' }, h('strong', {}, item.id === 'index' ? 'index.ts' : item.id), kindBadge(item.kind)),
        h('p', { class: 'muted' }, summary(item.description) || ' '),
        h('div', { class: 'chips' }, ...item.classes.slice(0, 6).map((c) => chip(c, 'mono'))),
        h('div', { class: 'stats' }, `${item.files.length} ${item.files.length === 1 ? 'файл' : 'файла'} · ${item.lines} реда`),
    );
}

// ---------------------------------------------------------------- level 3: one item

export function itemView(index: DocsIndex, pkg: DocsPackage, item: DocsItem): HTMLElement {
    const mainClass = item.files.flatMap((f) => f.symbols).find((s) => s.name === item.main && s.kind === 'class');
    const deps = index.dependencies(item);
    const users = index.usedBy(item);
    return h(
        'div',
        { class: 'view', style: `--pkg:${PACKAGE_COLORS[pkg.id]}` },
        crumbs([['Пакети', '#/packages'], [pkg.id, `#/packages/${pkg.id}`], [item.id, null]]),
        h('div', { class: 'title-row' }, h('h1', {}, item.id === 'index' ? 'index.ts' : item.id), kindBadge(item.kind)),
        h('div', { class: 'doc', html: docHtml(item.description) }),
        item.kind === 'game' ? gameParts(pkg, item) : null,
        mainClass ? layersPanel(index, mainClass) : null,
        ...item.files.map((file) => fileCard(pkg, item, file)),
        deps.length || users.length
            ? h(
                  'section',
                  { class: 'card' },
                  h('h2', {}, 'Връзки'),
                  deps.length ? h('div', {}, h('div', { class: 'label' }, 'Използва'), h('div', { class: 'chips' }, ...deps.map((d) => itemLink(index, d)))) : null,
                  users.length ? h('div', {}, h('div', { class: 'label' }, 'Използва се от'), h('div', { class: 'chips' }, ...users.map((d) => itemLink(index, d)))) : null,
              )
            : null,
    );
}

function itemLink(index: DocsIndex, item: DocsItem): HTMLElement {
    const pkg = index.packageOf(item);
    return h('a', { class: 'chip link', href: `#/packages/${pkg.id}/${item.id}`, style: `--pkg:${PACKAGE_COLORS[pkg.id]}` }, `${pkg.id} › ${item.id}`);
}

/** For a game: which class is the factory, the logic, the game — and a play button. */
function gameParts(pkg: DocsPackage, item: DocsItem): HTMLElement {
    const classes = item.files.flatMap((f) => f.symbols).filter((s) => s.kind === 'class');
    const role = (base: string) => classes.find((c) => extendsOf(c)?.name === base);
    const parts: [string, DocsSymbol | undefined, string][] = [
        ['Фабрика', role('GameFactory'), 'създава и конфигурира компонентите, избира асетите, създава логиката'],
        ['Логика', role('GameLogic'), 'state machine (XState): цялото поведение на играта'],
        ['Игра', role('Game'), 'свързва компонентите с логиката чрез сигнали'],
    ];
    return h(
        'section',
        { class: 'card game-parts' },
        h('h2', {}, 'Как е сглобена играта'),
        ...parts.map(([title, symbol, text]) =>
            h(
                'a',
                { class: 'row-link', href: symbol ? `#/packages/${pkg.id}/${item.id}/${symbol.name}` : '#' },
                h('span', { class: 'label' }, title),
                h('strong', { class: 'mono' }, symbol?.name ?? '—'),
                h('span', { class: 'muted' }, ` ${text}`),
            ),
        ),
        h('div', { class: 'actions' }, h('a', { class: 'button primary', href: `play.html?game=${item.id}` }, '▶ Играй'), h('a', { class: 'button', href: showcaseUrl(item.id) }, 'В showcase')),
    );
}

/** Config / Commands / Output of an element, component or game. */
function layersPanel(index: DocsIndex, symbol: DocsSymbol): HTMLElement | null {
    const ext = extendsOf(symbol);
    if (!ext || !LAYERED_BASES.includes(ext.name) || !ext.typeArgs.length) return null;
    const layers: [string, string, string | undefined][] = [
        ['Вход · config', 'настройки, текстове, асети за състоянията', ext.typeArgs[0]],
        ['Комуникация · commands', 'сигнали, които го управляват отвън', ext.typeArgs[1]],
        ['Изход · output', 'сигнали, които той изпраща', ext.typeArgs[2]],
    ];
    return h(
        'section',
        { class: 'card' },
        h('h2', {}, 'Трите слоя'),
        h(
            'div',
            { class: 'layers' },
            ...layers.map(([title, text, typeName]) => {
                const at = typeName ? index.symbols.get(typeName) : undefined;
                const members = at?.symbol.members ?? [];
                const inherited = Array.isArray(at?.symbol.extends) ? at.symbol.extends : [];
                return h(
                    'div',
                    { class: 'layer' },
                    h('div', { class: 'layer-title' }, title),
                    h('div', { class: 'muted small' }, text),
                    typeName ? h('div', { class: 'mono small', html: index.linkTypes(typeName) }) : h('div', { class: 'muted small' }, '—'),
                    h(
                        'ul',
                        { class: 'layer-members' },
                        ...members.map((m) => h('li', {}, h('code', { html: `${escapeHtml(m.name)}${m.optional ? '?' : ''}: ${index.linkTypes(m.type ?? '')}` }), m.doc ? h('div', { class: 'muted small' }, summary(m.doc)) : null)),
                        members.length === 0 && typeName ? h('li', { class: 'muted small' }, 'няма') : null,
                    ),
                    inherited.length ? h('div', { class: 'muted small', html: `+ от ${inherited.map((t) => index.linkTypes(t)).join(', ')}` }) : null,
                );
            }),
        ),
    );
}

function fileCard(pkg: DocsPackage, item: DocsItem, file: DocsFile): HTMLElement {
    const name = file.path.split('/').pop()!;
    const base = `#/packages/${pkg.id}/${item.id}`;
    return h(
        'section',
        { class: 'card' },
        h('div', { class: 'file-head' }, h('span', { class: 'mono' }, file.path), h('a', { class: 'button small', href: `${base}/file/${name}` }, `код · ${file.lines} реда`)),
        file.doc ? h('div', { class: 'doc', html: docHtml(file.doc) }) : null,
        ...file.symbols.map((s) =>
            h(
                'a',
                { class: 'row-link', href: `${base}/${s.name}` },
                kindTag(s.kind, s.abstract),
                h('strong', { class: 'mono' }, s.name),
                extendsOf(s) ? h('span', { class: 'muted mono small' }, ` extends ${extendsOf(s)!.name}`) : null,
                s.doc ? h('div', { class: 'muted small' }, summary(s.doc)) : null,
            ),
        ),
    );
}

// ---------------------------------------------------------------- level 4: one symbol

export function symbolView(index: DocsIndex, pkg: DocsPackage, item: DocsItem, file: DocsFile, symbol: DocsSymbol): HTMLElement {
    const ext = extendsOf(symbol);
    const name = file.path.split('/').pop()!;
    const base = `#/packages/${pkg.id}/${item.id}`;
    return h(
        'div',
        { class: 'view', style: `--pkg:${PACKAGE_COLORS[pkg.id]}` },
        crumbs([['Пакети', '#/packages'], [pkg.id, `#/packages/${pkg.id}`], [item.id, base], [symbol.name, null]]),
        h('div', { class: 'title-row' }, h('h1', { class: 'mono' }, symbol.name), kindTag(symbol.kind, symbol.abstract)),
        h(
            'div',
            { class: 'signature mono' },
            symbol.typeParams ? h('span', { html: index.linkTypes(symbol.typeParams) }) : null,
            ext ? h('div', { html: `extends ${index.linkTypes(ext.text)}` }) : null,
            Array.isArray(symbol.extends) && symbol.extends.length ? h('div', { html: `extends ${symbol.extends.map((t) => index.linkTypes(t)).join(', ')}` }) : null,
            symbol.implements?.length ? h('div', { html: `implements ${symbol.implements.map((t) => index.linkTypes(t)).join(', ')}` }) : null,
            symbol.signature ? h('div', { html: index.linkTypes(symbol.signature) }) : null,
            symbol.type ? h('div', { html: `= ${index.linkTypes(symbol.type)}` }) : null,
        ),
        h('div', { class: 'doc', html: docHtml(symbol.doc) }),
        symbol.members?.length ? membersSection(index, symbol) : null,
        h(
            'section',
            { class: 'card' },
            h(
                'div',
                { class: 'file-head' },
                h('h2', {}, 'Код'),
                h('div', { class: 'actions' }, h('a', { class: 'button small', href: `${base}/file/${name}` }, 'целия файл'), h('a', { class: 'button small', href: githubUrl(index.model, file.path, symbol.start, symbol.end), target: '_blank', rel: 'noopener' }, 'GitHub ↗')),
            ),
            h('div', { class: 'mono small muted' }, `${file.path} · редове ${symbol.start}–${symbol.end}`),
            codeBlock(file.source, symbol.start, symbol.end),
        ),
    );
}

function membersSection(index: DocsIndex, symbol: DocsSymbol): HTMLElement {
    const members = symbol.members ?? [];
    const groups: [string, DocsMember[]][] = [
        ['Конструктор', members.filter((m) => m.kind === 'constructor')],
        ['Свойства', members.filter((m) => m.kind === 'property')],
        ['Getters / setters', members.filter((m) => m.kind === 'getter' || m.kind === 'setter')],
        ['Методи', members.filter((m) => m.kind === 'method')],
    ];
    const order = { public: 0, protected: 1, private: 2 };
    return h(
        'section',
        { class: 'card' },
        h('h2', {}, symbol.kind === 'class' ? 'Членове' : 'Полета'),
        ...groups
            .filter(([, list]) => list.length)
            .map(([title, list]) =>
                h(
                    'div',
                    { class: 'member-group' },
                    h('div', { class: 'label' }, `${title} · ${list.length}`),
                    ...[...list].sort((a, b) => order[a.visibility ?? 'public'] - order[b.visibility ?? 'public']).map((m) => memberRow(index, m)),
                ),
            ),
    );
}

function memberRow(index: DocsIndex, m: DocsMember): HTMLElement {
    const flags = [m.visibility !== 'public' ? m.visibility : '', m.static ? 'static' : '', m.abstract ? 'abstract' : '', m.override ? 'override' : '', m.readonly ? 'readonly' : '', m.async ? 'async' : '', m.kind === 'getter' ? 'get' : m.kind === 'setter' ? 'set' : ''].filter(Boolean) as string[];
    const signature = m.type !== undefined ? `${m.optional ? '?' : ''}: ${m.type}` : (m.signature ?? '');
    return h(
        'div',
        { class: `member ${m.visibility ?? 'public'}` },
        h('div', { class: 'mono' }, ...flags.map((f) => h('span', { class: `flag ${f}` }, f)), h('strong', {}, m.name), h('span', { html: index.linkTypes(signature) })),
        m.doc ? h('div', { class: 'muted small', html: docHtml(m.doc) }) : null,
    );
}

// ---------------------------------------------------------------- whole file

export function fileView(index: DocsIndex, pkg: DocsPackage, item: DocsItem, file: DocsFile): HTMLElement {
    const name = file.path.split('/').pop()!;
    return h(
        'div',
        { class: 'view', style: `--pkg:${PACKAGE_COLORS[pkg.id]}` },
        crumbs([['Пакети', '#/packages'], [pkg.id, `#/packages/${pkg.id}`], [item.id, `#/packages/${pkg.id}/${item.id}`], [name, null]]),
        h('div', { class: 'title-row' }, h('h1', { class: 'mono' }, name), h('a', { class: 'button small', href: githubUrl(index.model, file.path), target: '_blank', rel: 'noopener' }, 'GitHub ↗')),
        h('div', { class: 'mono small muted' }, `src/${file.path} · ${file.lines} реда`),
        h('div', { class: 'chips' }, ...file.symbols.map((s) => h('a', { class: 'chip link mono', href: `#/packages/${pkg.id}/${item.id}/${s.name}` }, s.name))),
        codeBlock(file.source, 1, file.lines),
    );
}

// ---------------------------------------------------------------- small pieces

function codeBlock(source: string, start: number, end: number): HTMLElement {
    const lines = highlightLines(source).slice(start - 1, end);
    const html = lines.map((line, i) => `<div class="code-line"><span class="ln">${start + i}</span><span class="lc">${line || ' '}</span></div>`).join('');
    return h('div', { class: 'code', html });
}

function githubUrl(model: DocsModel, path: string, start?: number, end?: number): string {
    const lines = start ? `#L${start}${end && end !== start ? `-L${end}` : ''}` : '';
    return `https://github.com/${model.repo}/blob/${model.branch}/src/${path}${lines}`;
}

export function crumbs(parts: [string, string | null][]): HTMLElement {
    return h(
        'nav',
        { class: 'crumbs' },
        ...parts.flatMap(([label, href], i) => [i > 0 ? h('span', { class: 'sep' }, '›') : null, href ? h('a', { href }, label) : h('span', { class: 'here' }, label)]),
    );
}

function chip(text: string, extra = ''): HTMLElement {
    return h('span', { class: `chip ${extra}` }, text);
}

function kindBadge(kind: ItemKind): HTMLElement {
    return h('span', { class: `badge kind-${kind}` }, KIND_LABELS[kind]);
}

function kindTag(kind: string, abstract?: boolean): HTMLElement {
    return h('span', { class: `tag tag-${kind}` }, abstract ? `abstract ${kind}` : kind);
}
