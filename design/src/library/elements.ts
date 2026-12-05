import { Graphics } from 'pixi.js';
import {
    Avatar, Badge, BuildOption, BuildPad, Button, Checkbox, Chip, Dropdown, DurabilityMeter, Icon, Label, Panel, PlayingCard, ProgressBar, RadioButton, ScrollView, Slider, Spinner, Tabs, TextInput, Toggle, Tooltip, TurnTimer,
} from '@app/elements';
import { column, row, type Sample } from './samples';
import type { BuildContext, LibraryEntry } from './types';

type Samples = (ctx: BuildContext) => Sample[];

/** An element entry: its samples laid out in a column. */
function element(name: string, samples: Samples, minWidth?: number): LibraryEntry {
    return { id: `elements/${name.toLowerCase()}`, level: 'elements', name, file: `app/src/elements/${name}.ts`, build: (ctx) => column(samples(ctx), minWidth) };
}

/**
 * Every element of `app/src/elements`, in the order of the package's index.
 * Samples show the main variants; with the gold pack loaded, also the gold skin's look.
 */
export const ELEMENTS: LibraryEntry[] = [
    element('Label', ({ create, gold }) => [
        { caption: 'ui', part: create(Label, { texts: { text: 'Белот · Сантасе · Блекджек' }, size: 18 }) },
        { caption: 'serif / mono', part: row([create(Label, { texts: { text: 'Коз ♥' }, size: 20, font: 'serif' }), create(Label, { texts: { text: '151 т.' }, size: 16, font: 'mono' })], 20) },
        ...(gold ? [{ caption: 'златен скин', part: gold.create(Label, { texts: { text: 'НИЕ 72 : 58 ТЕ' }, size: 20, font: 'serif' }) }] : []),
    ]),
    element('Icon', ({ create }) => [
        { caption: 'вградени икони', part: row(['play', 'plus', 'close', 'send', 'refresh'].map((asset) => create(Icon, { asset, size: 28 })), 18) },
    ]),
    element('Panel', ({ create, gold }) => [
        { caption: 'фон', part: create(Panel, { width: 240, height: 80, background: { fill: 0x1f2c3a, radius: 14 } }) },
        ...(gold ? [{ caption: 'златен скин · плоча', part: gold.create(Panel, { width: 240, height: 64, background: gold.skin.plate() }) }] : []),
    ]),
    element('Button', ({ create, gold }) => [
        { caption: 'primary · secondary · danger', part: row([create(Button, { texts: { label: 'Играй' } }), create(Button, { texts: { label: 'Пас' }, variant: 'secondary' }), create(Button, { texts: { label: 'Изход' }, variant: 'danger' })]) },
        { caption: 'икони · изключен', part: row([create(Button, { icon: 'plus' }), create(Button, { icon: 'send', texts: { label: 'Изпрати' }, variant: 'secondary' }), create(Button, { texts: { label: 'Изключен' }, disabled: true })]) },
        ...(gold
            ? [{ caption: 'златен скин · тъмен · златен', part: row([gold.create(Button, { texts: { label: 'ПАС' }, assets: gold.skin.button('dark'), font: 'serif', width: 130 }), gold.create(Button, { texts: { label: 'ИГРАЙ' }, assets: gold.skin.button('gold'), font: 'serif', width: 130 })]) }]
            : []),
    ]),
    element('TextInput', ({ create }) => [
        { caption: 'празно · с текст', part: create(TextInput, { width: 260, texts: { placeholder: 'Твоето име' } }) },
        { caption: '', part: create(TextInput, { width: 260, value: 'Мартин' }) },
    ]),
    element('Slider', ({ create }) => [{ caption: 'стойност 3 от 10', part: create(Slider, { width: 260, min: 0, max: 10, step: 1, value: 3 }) }]),
    element('Toggle', ({ create }) => [{ caption: 'изкл · вкл', part: row([create(Toggle, { texts: { label: 'Звук' } }), create(Toggle, { texts: { label: 'Музика' }, value: true })], 24) }]),
    element('Checkbox', ({ create }) => [{ caption: 'изкл · вкл', part: row([create(Checkbox, { texts: { label: 'Без коз' } }), create(Checkbox, { texts: { label: 'Всичко коз' }, checked: true })], 24) }]),
    element('RadioButton', ({ create }) => [{ caption: 'избран · неизбран', part: row([create(RadioButton, { texts: { label: 'Лесно' }, value: 'easy', selected: true }), create(RadioButton, { texts: { label: 'Трудно' }, value: 'hard' })], 24) }]),
    element('Dropdown', ({ create }) => [
        { caption: 'затворен', part: create(Dropdown, { width: 240, value: 'belot', items: [{ value: 'belot', label: 'Белот' }, { value: 'santase', label: 'Сантасе' }, { value: 'blackjack', label: 'Блекджек' }] }) },
    ]),
    element('Tabs', ({ create }) => [
        { caption: 'с брояч', part: create(Tabs, { width: 300, value: 'table', items: [{ value: 'table', label: 'Маса' }, { value: 'hand', label: 'Ръка' }, { value: 'chat', label: 'Чат', badge: 2 }] }) },
    ]),
    element('ProgressBar', ({ create }) => [
        { caption: '35 %', part: create(ProgressBar, { width: 260, value: 0.35, showLabel: true }) },
        { caption: 'Spinner', part: row([create(Spinner, { size: 28 }), create(Spinner, { size: 40 })], 20) },
    ]),
    element('BuildPad', ({ create }) => [
        { caption: 'free · open · taken · blocked', part: row((['free', 'open', 'taken', 'blocked'] as const).map((status) => create(BuildPad, { size: 64, hitSize: 56, status })), 16) },
        { caption: 'избрана (заета кула, която гледаш)', part: create(BuildPad, { size: 64, hitSize: 56, status: 'taken', selected: true }) },
    ]),
    element('BuildOption', ({ create }) => {
        const texts = { name: 'Лунен обелиск', cost: '35', effect: '12 щета · 0,7 s', range: '2,5 кл.' };
        const picture = 'mystic-world/towerMoonBolt';
        return [
            { caption: 'обикновена · избрана · не стига · изключена', part: row([
                create(BuildOption, { texts, assets: { picture }, pixelArt: true }),
                create(BuildOption, { texts, assets: { picture }, pixelArt: true, selected: true }),
                create(BuildOption, { texts, assets: { picture }, pixelArt: true, short: true }),
                create(BuildOption, { texts, assets: { picture }, pixelArt: true, disabled: true }),
            ], 10) },
        ];
    }, 540),
    element('DurabilityMeter', ({ create }) => [
        { caption: '100 % · 60 % · 30 % · 10 %', part: row([1, 0.6, 0.3, 0.1].map((value) => create(DurabilityMeter, { width: 60, value })), 12) },
        { caption: 'база: 10 клетки', part: create(DurabilityMeter, { width: 140, height: 12, segments: 10, value: 0.7 }) },
    ]),
    element('Badge', ({ create }) => [{ caption: '3 · 120 · 99+', part: row([create(Badge, { value: 3 }), create(Badge, { value: 120, max: 999, color: 0xf0c060, textColor: 0x1a1200 }), create(Badge, { value: 150 })]) }]),
    element('Avatar', ({ create, gold }) => [
        { caption: 'инициали · пръстен · статус', part: row([create(Avatar, { texts: { name: 'Мартин Бранков' }, size: 56, status: 'online' }), create(Avatar, { texts: { name: 'Иван' }, size: 56, ring: 0xf0c060, status: 'offline' })], 18) },
        ...(gold ? [{ caption: 'златен скин · портрет', part: gold.create(Avatar, { texts: { name: 'Партньор' }, size: 72, image: gold.skin.avatar('partner') }) }] : []),
    ]),
    element('Tooltip', ({ create }) => {
        const target = create(Button, { texts: { label: 'Задръж ме' }, variant: 'secondary' });
        create(Tooltip, { texts: { text: 'Подсказка при задържане' }, target });
        return [{ caption: 'подсказката се показва при задържане (▶ Игра)', part: target }];
    }),
    element('ScrollView', ({ create }) => {
        const scroll = create(ScrollView, { width: 240, height: 120 });
        const content = new Graphics();
        for (let i = 0; i < 8; i++) content.roundRect(0, i * 36, 232, 30, 8).fill(i % 2 ? 0x17212c : 0x1f2c3a);
        scroll.content.addChild(content);
        return [{ caption: 'превърта се с пръст (▶ Игра)', part: scroll }];
    }),
    element('PlayingCard', ({ create, gold }) => [
        { caption: 'нарисувани', part: row([create(PlayingCard, { card: { rank: 'A', suit: 'H' }, width: 70, interactive: false }), create(PlayingCard, { card: { rank: 'K', suit: 'S' }, width: 70, interactive: false, assets: { style: 'classic' } }), create(PlayingCard, { faceUp: false, width: 70, interactive: false })], 10) },
        ...(gold
            ? [{ caption: 'златен скин', part: row([gold.create(PlayingCard, { card: { rank: 'A', suit: 'H' }, width: 70, interactive: false, assets: gold.cards }), gold.create(PlayingCard, { card: { rank: 'Q', suit: 'D' }, width: 70, interactive: false, assets: gold.cards }), gold.create(PlayingCard, { faceUp: false, width: 70, interactive: false, assets: gold.cards })], 10) }]
            : []),
    ]),
    element('Chip', ({ create }) => [{ caption: 'номинали', part: row([1, 5, 25, 100, 500].map((value) => create(Chip, { value, size: 44 })), 8) }]),
    element('TurnTimer', ({ create }) => [{ caption: 'кръг за хода', part: create(TurnTimer, { size: 72 }) }]),
];
