import type { ScoreLineKind, Seat, Strain, Vulnerability } from './rules';
import type { BridgeRules } from './types';

/** Input layer of the Bridge game: rules, names, texts and the asset pack. */
export interface BridgeConfig {
    rules: Partial<BridgeRules>;
    /** Asset pack to load (a folder in public/asset-packs). */
    assetPack: string;
    names: Record<Seat, string>;
    texts: {
        /** Seat → what the table shows (Север, Изток…). */
        seats: Record<Seat, string>;
        /** Suit / no-trump symbols for bids. */
        strains: Record<Strain, string>;
        buttons: { pass: string; double: string; redouble: string; bid: string; nextHand: string; newGame: string };
        /** Calls said at the portraits. */
        calls: { pass: string; double: string; redouble: string };
        /** `{board}`, `{dealer}`, `{zone}`. */
        header: string;
        zones: Record<Vulnerability, string>;
        phases: { bidding: string; playing: string; over: string };
        historyTitle: string;
        pickLevel: string;
        /** `{bid}` is e.g. „2♥“. */
        yourTurn: string;
        waiting: string;
        passedOut: string;
        /** `{contract}`, `{who}` – who plays: „Разиграваш ти“. */
        contract: string;
        declarerYou: string;
        declarerPartner: string;
        declarerOpponent: string;
        /** Open hand line: `{seat}`, `{controller}`. */
        dummyHint: string;
        dummyPlayer: string;
        dummyBot: string;
        /** Your own hand is the dummy: `{who}` plays it. */
        dummyYours: string;
        /** `{us}`, `{them}`, `{ourTarget}`, `{theirTarget}` (the target is only filled for the declaring side: „/ 10“). */
        tricks: string;
        /** Leading / following: `{suit}`, `{from}`. */
        lead: string;
        follow: string;
        free: string;
        /** Before the opening lead: `{who}` leads. */
        leader: string;
        fromDummy: string;
        /** Result screen. */
        result: { title: string; contract: string; tricks: string; total: string; made: string; down: string; passedOut: string; yourSideShort: string };
        lines: Record<ScoreLineKind, string>;
        menu: { title: string; newGame: string; rules: string; back: string };
        rules: string;
    };
    /** Colors of the drawn card faces. */
    cards: { paper: number; border: number; court: number; red: number; black: number };
}

export const DEFAULT_BRIDGE_CONFIG: BridgeConfig = {
    rules: {},
    assetPack: 'gold',
    names: { south: 'Вие', north: 'Иван', west: 'Георги', east: 'Елена' },
    texts: {
        seats: { north: 'Север', east: 'Изток', south: 'Юг', west: 'Запад' },
        strains: { C: '♣', D: '♦', H: '♥', S: '♠', NT: 'БК' },
        buttons: { pass: 'Пас', double: 'Контра', redouble: 'Реконтра', bid: 'Обяви', nextHand: 'Следващо раздаване', newGame: 'Нова игра' },
        calls: { pass: 'Пас', double: 'Контра!', redouble: 'Реконтра!' },
        header: 'Раздаване {board} · Раздава {dealer} · {zone}',
        zones: { none: 'Без зона', ns: 'Зона: Север–Юг', ew: 'Зона: Изток–Запад', both: 'Зона: и двете' },
        phases: { bidding: 'Наддаване', playing: 'Разиграване', over: 'Резултат' },
        historyTitle: 'История на наддаването',
        pickLevel: 'Избери ниво и цвят',
        yourTurn: 'Твой ред',
        waiting: 'Наддава {who}…',
        passedOut: 'Всички пас · 0 точки',
        contract: 'Договор {contract} · {who}',
        declarerYou: 'Разиграваш ти',
        declarerPartner: 'Разиграва {who}',
        declarerOpponent: 'Разиграва {who}',
        dummyHint: 'Открита ръка {seat} · {controller}',
        dummyPlayer: 'ти избираш от нея',
        dummyBot: 'избира {who}',
        dummyYours: 'Твоята ръка е открита · избира {who}',
        tricks: 'Взятки · Ние {us}{ourTarget} · Те {them}{theirTarget}',
        lead: 'Ти водиш · избери карта от {from}',
        follow: 'Следвай {suit} · {from}',
        free: 'Нямаш {suit} · играй коя да е · {from}',
        leader: 'Първа карта: {who}',
        fromDummy: 'откритата ръка на {seat}',
        result: {
            title: 'Резултат',
            contract: 'Договор {contract}',
            tricks: 'Взятки {tricks} (нужни {target})',
            total: 'Север–Юг: {ns}',
            made: 'Изпълнен',
            down: 'Под с {n}',
            passedOut: 'Всички пас',
            yourSideShort: 'Общо Север–Юг {total}',
        },
        lines: {
            contract: 'Договорени взятки',
            insult: 'Бонус за контра/реконтра',
            partScore: 'Частичен договор',
            game: 'Манш',
            smallSlam: 'Малък шлем',
            grandSlam: 'Голям шлем',
            overtricks: 'Надвзятки',
            undertricks: 'Неизпълнение',
        },
        menu: { title: 'Бридж', newGame: 'Нова игра', rules: 'Правила', back: 'Продължи' },
        rules: [
            '52 карти, 13 на място. Вие (Юг) и Север срещу Изток и Запад. Север раздава първи, после раздаването се върти по часовника.',
            'Наддаване: нива 1–7, цветове ♣ < ♦ < ♥ < ♠ < БК. Контра върху офертата на противника, реконтра върху контрата. Три паса след оферта я заключват.',
            'Разиграва първият от двойката, назовал цвета на договора. Отляво му води първата карта; после ръката на партньора му (дъмито) се открива и той я играе.',
            'Следвате цвета, ако имате. Козът бие всичко, иначе печели най-високата карта от водения цвят.',
            'Точки: дубликатен бридж за едно раздаване – договорени взятки, надвзятки, манш, шлем, контра; при неизпълнение – наказание. Зоната се сменя по 16-раздавателния цикъл.',
        ].join('\n'),
    },
    cards: { paper: 0xf6eedb, border: 0xb8a582, court: 0xf0dca6, red: 0xb3261e, black: 0x1d1a16 },
};
