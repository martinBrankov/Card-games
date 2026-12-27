import type { Suit } from '../../components';
import type { SantaseRules } from './rules';
import type { HandEndReason } from './types';

/** Input layer of the Santase game: rules, texts and the asset pack. */
export interface SantaseConfig {
    rules: Partial<SantaseRules>;
    playerName: string;
    botName: string;
    /** Show the bot's points during a hand (in a real game you keep count yourself). */
    showBotPoints: boolean;
    texts: {
        title: string;
        subtitle: string;
        talon: string;
        tricks: string;
        history: { title: string; empty: string; total: string };
        /** Shown on the empty table. */
        hint: string;
        actions: { exchange: string; close: string; nextHand: string; newMatch: string };
        suits: Record<Suit, string>;
        /** “Ти” / “Бот” for announcements. */
        youDeclare: string;
        botDeclares: string;
        closed: string;
        exchanged: string;
        handWon: string;
        handLost: string;
        reasons: Record<HandEndReason, string>;
        matchWon: string;
        matchLost: string;
        points: string;
        gamePoints: string;
    };
    /** Asset pack to load (a folder in public/asset-packs). Another pack reskins the table. */
    assetPack: string;
}

export const DEFAULT_SANTASE_CONFIG: SantaseConfig = {
    rules: {},
    playerName: 'Ти',
    botName: 'Бот',
    showBotPoints: false,
    texts: {
        title: 'Сантасе',
        subtitle: 'До 66 точки · мач до 11',
        talon: 'Талон',
        tricks: 'Взятки',
        history: { title: 'Моите взятки', empty: 'Още нямаш взятки.', total: 'От взятки' },
        hint: 'Докосни карта 2 пъти',
        actions: { exchange: 'Смени 9', close: 'Затвори', nextHand: 'Следващо раздаване', newMatch: 'Нов мач' },
        suits: { S: '♠', H: '♥', D: '♦', C: '♣' },
        youDeclare: 'Обяви',
        botDeclares: 'Ботът обяви',
        closed: 'Талонът е затворен',
        exchanged: 'Смяна на деветката',
        handWon: 'Печелиш раздаването',
        handLost: 'Ботът печели раздаването',
        reasons: { reached66: '66 точки', lastTrick: 'последна взятка', closeFailed: 'затварянето не успя' },
        matchWon: 'Печелиш мача!',
        matchLost: 'Ботът печели мача',
        points: 'т.',
        gamePoints: 'игр. т.',
    },
    assetPack: 'gold',
};
