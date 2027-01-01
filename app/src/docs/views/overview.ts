import { PACKAGE_COLORS as C, arrow, box, diagram, route } from '../diagram';
import { h } from '../dom';

/** Level 0: what the project is and how the architecture works, in four diagrams. */
export function overviewView(): HTMLElement {
    return h(
        'div',
        { class: 'view' },
        h('h1', {}, 'Архитектура'),
        h(
            'p',
            { class: 'lead' },
            'Мобилни игри с карти на PixiJS 8 + TypeScript. Комуникацията между частите е чрез сигнали (RxJS), класовете се създават чрез dependency injection, а логиката на всяка игра е state machine (XState).',
        ),
        quickLinks(),
        section('1 · Пакети', 'Четири пакета на нива. Всеки знае само за пакета под себе си; core знае за всички. Границите се проверяват при всеки build.', packagesDiagram()),
        section('2 · Елемент и компонент', 'Всеки елемент и компонент има три слоя и няма директни връзки с другите. Създава го Injector-ът, а връзката е през сигнални бъсове.', layersDiagram()),
        section('3 · Как тръгва една игра', 'Играта не знае за core: описва от какво има нужда (GameHost), а core ѝ го дава. Фабриката сглобява, логиката решава, играта свързва.', gameDiagram()),
        section('4 · Асетите', 'Асетите са отделно от кода, в пакети. Всяка игра избира пакет; ролите (маса, гръб, противник) се зареждат под имена „пакет/роля“.', assetsDiagram()),
        workflow(),
    );
}

function quickLinks(): HTMLElement {
    const link = (href: string, title: string, text: string) => h('a', { class: 'quick', href }, h('strong', {}, title), h('span', {}, text));
    return h(
        'div',
        { class: 'quick-links' },
        link('#/packages', 'Пакети →', 'пакет · елемент · клас · код'),
        link('#/games', 'Игри →', 'Сантасе, Блекджек'),
        link('#/assets', 'Асети →', 'пакети с асети'),
        link('showcase.html', 'Showcase ↗', 'всички компоненти на живо'),
    );
}

function section(title: string, text: string, svg: string): HTMLElement {
    return h('section', { class: 'card' }, h('h2', {}, title), h('p', { class: 'muted' }, text), h('div', { class: 'diagram-wrap', html: svg }));
}

function packagesDiagram(): string {
    const rows = [
        { id: 'core', lines: ['сглобява приложението, стартира игрите', 'DI · мрежа · услуги · showcase', 'знае за всички · npm: всичко'] },
        { id: 'game', lines: ['фабрика + логика (XState) + свързване', 'Белот, Сантасе, Блекджек', 'знае за components · npm: rxjs, xstate'] },
        { id: 'components', lines: ['сбор от елементи с обща логика', 'Hand, TrickArea, Portrait, Talon…', 'знае за elements · npm: pixi.js, rxjs'] },
        { id: 'elements', lines: ['най-малките градивни частици', 'Button, TextInput, PlayingCard…', 'не знае за никого · npm: pixi.js, rxjs'] },
    ];
    const top = 10;
    const height = 92;
    const gap = 30;
    const body = rows
        .map((row, i) => {
            const y = top + i * (height + gap);
            const next = i < rows.length - 1 ? arrow(180, y + height + 2, 180, y + height + gap - 2, 'знае за') : '';
            return box({ x: 20, y, w: 320, h: height, title: row.id, lines: row.lines, color: C[row.id], href: `#/packages/${row.id}` }) + next;
        })
        .join('');
    return diagram(360, top + rows.length * (height + gap) - gap + 10, body, 'Пакетите и кой за кого знае');
}

function layersDiagram(): string {
    const body = [
        box({ x: 10, y: 10, w: 165, h: 76, title: 'config', lines: ['вход: асети за състоянията,', 'текстове, размери'], color: C.elements }),
        box({ x: 185, y: 10, w: 165, h: 76, title: 'commands', lines: ['комуникация: сигнали', 'отвън – setLabel…'], color: C.components }),
        arrow(92, 88, 150, 126),
        arrow(268, 88, 210, 126),
        box({ x: 80, y: 128, w: 200, h: 80, title: 'Елемент / Компонент', lines: ['Container на Pixi', 'без връзки с другите'], color: C.accent }),
        route('M 6 168 L 76 168', 'DI', 10, 160),
        arrow(180, 210, 180, 246),
        box({ x: 80, y: 248, w: 200, h: 66, title: 'output', lines: ['изход: press, change…'], color: C.game }),
        arrow(180, 316, 180, 352, 'source: id'),
        box({ x: 20, y: 354, w: 320, h: 60, title: 'APP_BUS · сигнален бъс (RxJS)', lines: ['всеки с id е закачен; адрес = id'], color: C.neutral }),
        route('M 340 384 H 355 V 48 H 353'),
        `<text x="346" y="230" class="d-label" text-anchor="end">target: id</text>`,
    ].join('');
    return diagram(360, 424, body, 'Трите слоя на елемент и компонент');
}

function gameDiagram(): string {
    const body = [
        box({ x: 20, y: 10, w: 320, h: 62, title: 'core · App / play.html', lines: ['launchGame(id, пакет с асети)'], color: C.core }),
        arrow(180, 74, 180, 100),
        box({ x: 20, y: 102, w: 320, h: 92, title: 'ContainerGameHost → GameHost', lines: ['create()  → Injector (DI)', 'loadPack() → Pixi Assets', 'scene      → Container на сцената'], color: C.core }),
        arrow(180, 196, 180, 222),
        box({ x: 20, y: 224, w: 320, h: 92, title: 'Game.start()', lines: ['1. зарежда пакета с асети', '2. фабриката → компоненти + логика', '3. свързване · подреждане · run()'], color: C.game }),
        arrow(110, 318, 95, 344),
        arrow(250, 318, 265, 344),
        box({ x: 10, y: 346, w: 165, h: 92, title: 'GameFactory', lines: ['createComponents()', 'assetPack · роли', 'createLogic()'], color: C.game, small: true }),
        box({ x: 185, y: 346, w: 165, h: 92, title: 'GameLogic · XState', lines: ['състояния, guards, паузи', 'send(event)', 'state$ · on$(обявление)'], color: C.game, small: true }),
        arrow(180, 440, 180, 466),
        box({ x: 20, y: 468, w: 320, h: 92, title: 'Game свързва (само сигнали)', lines: ['компонент.output → logic.send(event)', 'logic.on$ / state$ → компонент.commands', 'game.output → core (звук, лог)'], color: C.components }),
    ].join('');
    return diagram(360, 570, body, 'Как тръгва една игра');
}

function assetsDiagram(): string {
    const body = [
        box({ x: 20, y: 10, w: 320, h: 92, title: 'public/asset-packs/', lines: ['index.json → пакети + роли', '<пакет>/pack.json → роля → файл', 'gold · green-classic · blue-night…'], color: C.neutral }),
        arrow(180, 104, 180, 130),
        box({ x: 20, y: 132, w: 320, h: 76, title: 'Игра', lines: ["config.assetPack = 'blue-night'", 'factory.assetRoles = table, cardBack, opponent'], color: C.game, small: true }),
        arrow(180, 210, 180, 236),
        box({ x: 20, y: 238, w: 320, h: 76, title: 'host.loadPack() · core', lines: ['чете pack.json, зарежда файловете', "под имена 'blue-night/table'…"], color: C.core, small: true }),
        arrow(180, 316, 180, 342),
        box({ x: 20, y: 344, w: 320, h: 76, title: 'Компоненти', lines: ["Backdrop { background: 'blue-night/table' }", "Hand { back: 'blue-night/cardBack' }"], color: C.components, small: true }),
    ].join('');
    return diagram(360, 430, body, 'Как се зареждат асетите');
}

function workflow(): HTMLElement {
    const steps: [string, string][] = [
        ['Код', 'Промяна в src/ → push в main.'],
        ['Проверка', 'check-architecture (границите между пакетите) → tsc → vite build.'],
        ['Публикуване', 'GitHub Actions → GitHub Pages: документация, showcase, игри.'],
        ['Обновяване', 'Документацията и витрината се презареждат сами. Отворена игра не се прекъсва: новата версия идва при следващото отваряне.'],
    ];
    return h(
        'section',
        { class: 'card' },
        h('h2', {}, '5 · От кода до телефона'),
        h('ol', { class: 'steps' }, ...steps.map(([title, text]) => h('li', {}, h('strong', {}, title), ' ', text))),
    );
}
