import type { MockTransport } from './MockTransport';
import type { ChatMessage, Room } from './protocol';

/**
 * Fake backend logic for the mock connection: chat and lobby.
 * Replace with the real server – the client code doesn't change.
 *
 * Protocol
 *   chat:send     → (push) chat:message { from, text, ts }   to everyone
 *   lobby:list    → Room[]
 *   room:create   { name, game } → Room          (push lobby:update)
 *   room:join     { code } → Room | error        (push lobby:update)
 */
const BOTS = ['Иван', 'Мария', 'Георги', 'Елена'];
const REPLIES = [
    'Хайде по-бързо 😄',
    'Добър ход!',
    'Кой е на ход?',
    'Имам белот 😎',
    'Още един рунд?',
    'Ха-ха',
    'Пас',
    'Чакай малко, звъни ми телефонът',
];

const MAX_BY_GAME: Record<string, number> = { belot: 4, santase: 2, poker: 6, blackjack: 5 };

export function installMockGame(mock: MockTransport): void {
    const rooms: Room[] = [
        { code: '482913', name: 'Вечерен белот', game: 'belot', players: 3, maxPlayers: 4 },
        { code: '107733', name: 'Само за напреднали', game: 'belot', players: 4, maxPlayers: 4 },
        { code: '550021', name: 'Сантасе 1 на 1', game: 'santase', players: 1, maxPlayers: 2 },
        { code: '908114', name: 'Покер вечер', game: 'poker', players: 4, maxPlayers: 6 },
        { code: '331870', name: 'Блекджек маса', game: 'blackjack', players: 2, maxPlayers: 5 },
        { code: '664402', name: 'Белот за начинаещи', game: 'belot', players: 1, maxPlayers: 4 },
        { code: '219955', name: 'Турнир – финал', game: 'poker', players: 6, maxPlayers: 6 },
    ];

    const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

    // ---- chat
    mock.handle('chat:send', (p: { from: string; text: string }, { push }) => {
        const text = String(p?.text ?? '').slice(0, 300);
        if (!text.trim()) throw new Error('Празно съобщение');
        push('chat:message', { from: p.from || 'Аз', text, ts: Date.now() } satisfies ChatMessage);
        // a bot answers sometimes
        if (Math.random() < 0.7) {
            setTimeout(
                () => push('chat:message', { from: BOTS[Math.floor(Math.random() * BOTS.length)], text: REPLIES[Math.floor(Math.random() * REPLIES.length)], ts: Date.now() }),
                700 + Math.random() * 1500,
            );
        }
        return { ok: true };
    });

    // ---- lobby
    mock.handle('lobby:list', async () => {
        await delay(450); // so the loading state is visible
        return rooms.map((r) => ({ ...r }));
    });

    mock.handle('room:create', async (p: { name: string; game: string }, { push }) => {
        await delay(250);
        const name = String(p?.name ?? '').trim();
        if (!name) throw new Error('Въведи име на стаята');
        if (rooms.some((r) => r.name.toLowerCase() === name.toLowerCase())) throw new Error('Вече има стая с това име');
        let code: string;
        do code = String(Math.floor(100000 + Math.random() * 900000));
        while (rooms.some((r) => r.code === code));
        const room: Room = { code, name, game: p.game || 'belot', players: 1, maxPlayers: MAX_BY_GAME[p.game] ?? 4 };
        rooms.unshift(room);
        push('lobby:update', null);
        return room;
    });

    mock.handle('room:join', async (p: { code: string }, { push }) => {
        await delay(250);
        const room = rooms.find((r) => r.code === String(p?.code ?? ''));
        if (!room) throw new Error(`Няма стая с код ${p?.code ?? ''}`);
        if (room.players >= room.maxPlayers) throw new Error('Стаята е пълна');
        room.players++;
        push('lobby:update', null);
        return { ...room };
    });
}
