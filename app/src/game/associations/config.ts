import type { ErrorCode } from './server/protocol';

/** Input layer of „Съзвучия“: server address, texts and the asset pack. */
export interface AssociationsConfig {
    /**
     * `wss://…` of the real server; null = the demo server runs in this page (rooms live only on this device,
     * other players are bots). Set it with `?server=wss://…` on the link (remembered on the device).
     */
    serverUrl: string | null;
    /** Room code from the invite link (`?room=123456`). */
    inviteCode: string | null;
    /** The page address for invite links (without query). */
    pageUrl: string;
    texts: {
        title: string;
        subtitle: string;
        connection: { idle: string; connecting: string; open: string; reconnecting: string; closed: string };
        /** In brackets after the connection state. */
        kind: { mock: string; websocket: string };
        name: { label: string; placeholder: string };
        lobby: { title: string; create: string; join: string; full: string; code: string; empty: string; createTitle: string; roomName: string; cancel: string; confirm: string; game: string };
        invite: (code: string) => string;
        /** Outside, with an invite link. */
        inviteTo: (code: string) => string;
        demo: string;
        room: (code: string, name: string) => string;
        waiting: (count: number, min: number, max: number) => string;
        waitHost: (host: string) => string;
        host: string;
        bot: string;
        offline: string;
        leader: string;
        answered: string;
        round: (round: number, rounds: number, leader: string) => string;
        timer: (seconds: number) => string;
        clueField: (n: number) => string;
        cluePlaceholder: string;
        clueShown: (n: number, text: string) => string;
        thinking: (leader: string) => string;
        hints: {
            leader: string;
            leaderNeedsClues: string;
            guess: string;
            sent: string;
            waitingFor: (done: number, all: number) => string;
            revealNone: string;
        };
        noteBy: (n: number, names: string[]) => string;
        reveal: { title: (gain: number) => string; leaderTitle: (gain: number) => string; none: string; subtitle: (leader: string, clues: string) => string };
        over: { win: string; shared: (names: string[]) => string; winner: (name: string) => string; subtitle: (score: number, place: number) => string; title: (rounds: number) => string };
        score: { title: string; total: string };
        points: (n: number) => string;
        actions: { again: string; join: string; start: string; bot: string; invite: string; confirm: string; leave: string; lobby: string };
        copied: string;
        reconnecting: string;
        needName: string;
        lost: { title: string; expired: string; closed: string };
        errors: Record<ErrorCode | 'timeout' | 'disconnected', string>;
    };
    assetPack: string;
}

export const DEFAULT_ASSOCIATIONS_CONFIG: AssociationsConfig = {
    serverUrl: null,
    inviteCode: null,
    pageUrl: '',
    texts: {
        title: 'СЪЗВУЧИЯ',
        subtitle: 'Две подсказки · шест картини',
        connection: { idle: 'Няма връзка', connecting: 'Свързване…', open: 'Свързан', reconnecting: 'Възстановяване…', closed: 'Без връзка' },
        kind: { mock: 'демо', websocket: 'сървър' },
        name: { label: 'Твоето име', placeholder: 'напр. Мартин' },
        lobby: {
            title: 'Стаи',
            create: 'Нова стая',
            join: 'Влез',
            full: 'Пълна',
            code: 'Код на стаята',
            empty: 'Няма отворени стаи – създай нова',
            createTitle: 'Нова стая',
            roomName: 'Име на стаята (по желание)',
            cancel: 'Отказ',
            confirm: 'Създай',
            game: 'Съзвучия',
        },
        invite: (code) => `Покана: код ${code} или линка`,
        inviteTo: (code) => `Покана за стая ${code} – напиши име и влез`,
        demo: 'Демо без сървър: стаята е само на това устройство – добави ботове',
        room: (code, name) => `${name} · код ${code}`,
        waiting: (n, min, max) => (n < min ? `Чакаме играчи: ${n} от поне ${min} (до ${max})` : `${n} играчи – домакинът може да започне`),
        waitHost: (host) => `Чакаме ${host} да започне играта`,
        host: 'домакин',
        bot: 'бот',
        offline: 'офлайн',
        leader: 'води',
        answered: '✓',
        round: (r, n, leader) => `Рунд ${r} от ${n} · води ${leader}`,
        timer: (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`,
        clueField: (n) => `${n} · Подсказка за карта ${n}`,
        cluePlaceholder: 'дума или кратка фраза',
        clueShown: (n, text) => `${n} · ${text}`,
        thinking: (leader) => `${leader} избира две карти и пише подсказки…`,
        hints: {
            leader: 'Избери карта 1 и карта 2, после напиши подсказките',
            leaderNeedsClues: 'Напиши и двете подсказки (до 60 знака)',
            guess: 'Коя карта е за подсказка 1 и коя за 2?',
            sent: 'Изпратено – чакаме останалите',
            waitingFor: (done, all) => `Отговорили: ${done} от ${all}`,
            revealNone: 'Няма подсказки навреме – рундът е без точки',
        },
        noteBy: (n, names) => `${n}: ${names.join(', ')}`,
        reveal: {
            title: (g) => (g > 0 ? `+${g} ${g === 1 ? 'точка' : 'точки'}` : 'Без точки този рунд'),
            leaderTitle: (g) => (g > 0 ? `Подсказките ти донесоха +${g}` : 'Подсказките ти – без точки'),
            none: 'Рундът е без точки',
            subtitle: (leader, clues) => `${leader}: ${clues}`,
        },
        over: {
            win: 'Ти печелиш!',
            shared: (names) => `Споделено първо място: ${names.join(', ')}`,
            winner: (name) => `Печели ${name}`,
            subtitle: (score, place) => `Ти: ${score} ${score === 1 ? 'точка' : 'точки'}, ${place}. място`,
            title: (rounds) => `Край на играта · ${rounds} рунда`,
        },
        score: { title: 'Точки по рундове', total: 'Σ' },
        points: (n) => `${n} т.`,
        actions: { again: 'Нова игра', join: 'Влез в стаята', start: 'Започни', bot: '+ Бот', invite: 'Покани', confirm: 'Потвърди', leave: 'Излез', lobby: 'Към лобито' },
        copied: 'Линкът за покана е копиран',
        reconnecting: 'Възстановяване на връзката…',
        needName: 'Напиши името си',
        lost: { title: 'Връщане към лобито', expired: 'Стаята вече не съществува (изтекла е или сървърът е рестартиран).', closed: 'Връзката със сървъра се прекъсна.' },
        errors: {
            badRequest: 'Невалидна заявка',
            badName: 'Името трябва да е от 1 до 16 знака',
            notFound: 'Няма стая с този код',
            full: 'Стаята е пълна (6 играчи)',
            started: 'Партията в тази стая вече е започнала',
            expired: 'Стаята вече не съществува',
            notInRoom: 'Не си в стая',
            notHost: 'Само домакинът може това',
            tooFew: 'Нужни са поне 3 играчи',
            phase: 'Не е време за това',
            stale: 'Рундът вече приключи',
            notYourTurn: 'Не е твой ред',
            badCards: 'Избери две различни карти от масата',
            badClue: 'Подсказките трябва да са от 1 до 60 знака',
            already: 'Вече потвърди',
            timeout: 'Сървърът не отговори',
            disconnected: 'Няма връзка',
        },
    },
    assetPack: 'associations',
};
