import type { AssociationsSession } from './session';

/** The 12 illustrations, in card order (card n shows `CARD_ROLES[n]` from the pack). */
export const CARD_ROLES = [
    'artMoonDoor', 'artPaperTide', 'artCloudStairs', 'artSunKey', 'artLanternRain', 'artOrbitGarden',
    'artMirrorMountain', 'artHourglassTree', 'artKiteWindow', 'artFishMoon', 'artThreadIsland', 'artCometCup',
] as const;

/** Input layer of „Съзвучия“: texts, the way to the room and the asset pack. */
export interface AssociationsConfig {
    texts: {
        title: string;
        subtitle: string;
        /** „Рунд 2 / 4 · Водещ: Ана“. */
        round: (round: number, rounds: number, leader: string) => string;
        lobbyTitle: (code: string) => string;
        entryTitle: string;
        placeholders: { name: string; code: string; hint: (n: number) => string };
        hint: (n: number, text: string) => string;
        status: {
            entry: string;
            lobbyHost: (players: number) => string;
            lobbyGuest: string;
            leaderWrites: string;
            leaderWaits: string;
            pickLeader: string;
            pickGuess: string;
            confirmed: string;
            waitLeader: string;
            reveal: string;
            copied: string;
        };
        actions: { create: string; join: string; start: string; confirm: string; copy: string; leave: string; back: string; zoom: string };
        link: Record<'connecting' | 'open' | 'reconnecting' | 'lost', string>;
        reveal: {
            gain: (points: number) => string;
            leaderGain: (name: string, points: number) => string;
            noPoints: string;
            hintTimeout: string;
            guessTimeout: string;
        };
        final: { title: string; winner: (names: string[]) => string; shared: (names: string[]) => string; rank: (rank: number, name: string, score: number) => string };
        errors: { needName: string; needCode: string; failed: string };
        previewHint: string;
    };
    /** The name filled in at the start. */
    playerName: string;
    /** A room code from an invite link (fills the code field). */
    room: string | null;
    /** Where the room lives; null = an offline room with two bots (demo, design tool). */
    session: (() => AssociationsSession) | null;
    /** The page address for invite links (without the room); null = the current page. */
    inviteBase: string | null;
    assetPack: string;
}

export const DEFAULT_ASSOCIATIONS_CONFIG: AssociationsConfig = {
    texts: {
        title: 'СЪЗВУЧИЯ',
        subtitle: 'Картини и думи',
        round: (round, rounds, leader) => `Рунд ${round} / ${rounds} · Водещ: ${leader}`,
        lobbyTitle: (code) => `Стая ${code}`,
        entryTitle: 'Частна стая за 3 – 6 души',
        placeholders: { name: 'Твоето име', code: 'Код на стая', hint: (n) => `Подсказка ${n}` },
        hint: (n, text) => `${n} · ${text}`,
        status: {
            entry: 'Създай стая или влез с код от покана',
            lobbyHost: (n) => (n < 3 ? `Чакаме играчи: ${n} / 3 минимум` : `Готови сте: ${n} играчи. Започни, когато са всички.`),
            lobbyGuest: 'Чакаме домакина да започне',
            leaderWrites: 'Избери две карти и дай подсказка за всяка',
            leaderWaits: 'Водещият избира карти и пише подсказки…',
            pickLeader: 'Подсказките са изпратени. Чакаме отговорите',
            pickGuess: 'Избери карта за 1 и за 2, после потвърди',
            confirmed: 'Потвърдено. Чакаме останалите',
            waitLeader: 'Водещият не отговаря в този рунд',
            reveal: 'Верните карти са отбелязани',
            copied: 'Линкът е копиран',
        },
        actions: { create: 'Създай стая', join: 'Влез', start: 'Започни', confirm: 'Потвърди', copy: 'Копирай линк', leave: 'Напусни', back: 'Към лобито', zoom: 'Преглед' },
        link: { connecting: 'Свързване…', open: 'Свързан', reconnecting: 'Възстановяване на връзката…', lost: 'Връзката е изгубена' },
        reveal: {
            gain: (p) => (p === 0 ? 'Този рунд без точки за теб' : `+${p} ${p === 1 ? 'точка' : 'точки'} за теб`),
            leaderGain: (name, p) => `${name} (водещ): +${p}`,
            noPoints: 'Без точки',
            hintTimeout: 'Времето за подсказки изтече – рундът е без точки',
            guessTimeout: 'Времето за отговори изтече',
        },
        final: {
            title: 'Край на партията',
            winner: (names) => `Победител: ${names[0]}`,
            shared: (names) => `Първо място делят: ${names.join(', ')}`,
            rank: (rank, name, score) => `${rank}. ${name} · ${score}`,
        },
        errors: { needName: 'Въведи име', needCode: 'Въведи кода на стаята', failed: 'Не успях. Опитай пак.' },
        previewHint: 'Докосни, за да затвориш',
    },
    playerName: '',
    room: null,
    session: null,
    inviteBase: null,
    assetPack: 'associations',
};
