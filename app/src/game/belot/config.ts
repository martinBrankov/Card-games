import type { DeclarationKind } from './declarations';
import type { Call, Seat } from './rules';
import type { HandOutcome } from './scoring';
import type { BelotRules } from './types';

/** Input layer of the Belot game: rules, names, texts, card look and the asset pack. */
export interface BelotConfig {
    rules: Partial<BelotRules>;
    /** Asset pack to load (a folder in public/asset-packs). */
    assetPack: string;
    names: Record<Seat, string>;
    texts: {
        us: string;
        them: string;
        /** What a player says when calling. */
        calls: Record<Call, string>;
        /** Button labels. */
        buttons: { pass: string; noTrumps: string; allTrumps: string; double: string; redouble: string; nextHand: string; newMatch: string };
        declarations: Record<DeclarationKind, string>;
        belot: string;
        /** Mark on the dealer's portrait. */
        dealer: string;
        /** Under the open score plate: the current game's points (`{left}`, `{right}`). */
        rounds: string;
        /** Under the closed score plate: the points of the hand being played (`{left}`, `{right}`). */
        current: string;
        allPassed: string;
        outcomes: Record<HandOutcome, string>;
        capot: string;
        handWon: string;
        handLost: string;
        matchWon: string;
        matchLost: string;
        menu: { title: string; newGame: string; rules: string; back: string };
        rules: string;
        /** Waiting for the other players of an online table. */
        searching: string;
    };
    /** Colors of the drawn card faces. */
    cards: { paper: number; border: number; court: number; red: number; black: number };
}

export const DEFAULT_BELOT_CONFIG: BelotConfig = {
    rules: {},
    assetPack: 'gold',
    names: { south: 'Вие', north: 'Иван', west: 'Георги', east: 'Елена' },
    texts: {
        searching: 'Търсене на играчи…',
        us: 'Ние',
        them: 'Те',
        calls: { C: '♣', D: '♦', H: '♥', S: '♠', NT: 'Без коз', AT: 'Всичко коз', PASS: 'Пас', DOUBLE: 'Контра!', REDOUBLE: 'Ре-контра!' },
        buttons: { pass: 'Пас', noTrumps: 'Без коз', allTrumps: 'Всичко коз', double: 'Контра', redouble: 'Ре-контра', nextHand: 'Следваща раздавка', newMatch: 'Нова игра' },
        declarations: { tierce: 'Терца', quarte: 'Кварта', quint: 'Квинта', carre: 'Каре' },
        belot: 'Белот!',
        dealer: 'Р',
        rounds: '{left} : {right}',
        current: '{left} : {right}',
        allPassed: 'Всички пас',
        outcomes: { made: 'Изкарана', inside: 'Вътре!', hanging: 'Висяща', doubledWon: 'Контрата мина', doubledLost: 'Контрата ги бие' },
        capot: 'Капо!',
        handWon: 'Ръката е ваша',
        handLost: 'Ръката е тяхна',
        matchWon: 'Печелите играта!',
        matchLost: 'Противниците печелят',
        menu: { title: 'Белот', newGame: 'Нова игра', rules: 'Правила', back: 'Продължи' },
        rules: [
            '32 карти, вие и партньорът срещу двама. Играе се обратно на часовника.',
            'Наддаване: ♣ < ♦ < ♥ < ♠ < Без коз < Всичко коз; контра ×2, ре-контра ×4.',
            'Отговаряте на боя; в коза и във Всичко коз качвате. Нямате боя: цакате (освен ако партньорът държи).',
            'Анонси: терца 20, кварта 50, квинта 100, каре 100 / 150 (деветки) / 200 (валета), белот 20.',
            'Последната ръка +10, капо +90. Който е наддал, трябва да има повече, иначе е вътре.',
            'Игра до 151: печели отборът, който първи стигне 151 и има повече точки; при равенство – още едно раздаване; играта не свършва с раздаване, завършило с капо.',
        ].join('\n'),
    },
    cards: { paper: 0xf6eedb, border: 0xb8a582, court: 0xf0dca6, red: 0xb3261e, black: 0x1d1a16 },
};
