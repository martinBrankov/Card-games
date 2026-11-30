import { Container, Graphics } from 'pixi.js';
import { PlayerSeat } from '../../../components';
import { TurnTimer } from '../../../elements';
import type { Story } from '../types';

const TURN_MS = 8000;

export const seatsStory: Story = {
    id: 'seats',
    name: 'PlayerSeat · TurnTimer',
    group: 'Карти',
    create({ create, log, action }) {
        const view = new Container();
        const felt = new Graphics();
        const players = [
            { name: 'Мартин', cards: 8, score: 42, online: true },
            { name: 'Иван', cards: 8, score: 17, online: true },
            { name: 'Мария Петрова', cards: 7, score: 60, online: false, status: 'Офлайн' },
            { name: 'Георги', cards: 8, score: 35, online: true },
        ];
        const seats = players.map((p, i) =>
            create(PlayerSeat, { id: `seat-${i}`, texts: { name: p.name, status: p.status ?? '' }, cardCount: p.cards, score: p.score, online: p.online }),
        );
        const center = create(TurnTimer, { id: 'turn-timer', size: 84 });
        view.addChild(felt, center, ...seats);

        let turn = -1;
        const next = () => {
            if (turn >= 0) seats[turn].commands.emit('setActive', { active: false });
            turn = (turn + 1) % seats.length;
            seats[turn].commands.emit('setActive', { active: true, turnMs: TURN_MS });
            center.commands.emit('start', TURN_MS);
            seats.forEach((s, i) => i !== 2 && s.commands.emit('setStatus', i === turn ? 'Мисли…' : ''));
        };
        seats.forEach((seat) =>
            seat.output.on('expire').subscribe(() => {
                seat.commands.emit('setStatus', 'Пас');
                log(`${seat.displayName}: времето изтече → пас`);
                setTimeout(() => !seat.destroyed && seats[turn] === seat && next(), 600);
            }),
        );
        next();

        action('Следващ ход', next);
        action('Изиграй карта', () => {
            const s = seats[turn];
            s.commands.emit('setCardCount', Math.max(0, s.cardCount - 1));
            log(`${s.displayName} изигра карта`);
            next();
        });
        action('Белот!', () => seats[turn].commands.emit('setStatus', 'Белот!'));
        let paused = false;
        action('Пауза', () => {
            paused = !paused;
            center.commands.emit(paused ? 'pause' : 'resume');
            seats[turn].commands.emit(paused ? 'pauseTimer' : 'resumeTimer');
        });

        return {
            view,
            layout(w, h) {
                const sw = seats[0].layoutWidth;
                const sh = seats[0].layoutHeight;
                const cx = w / 2;
                const cy = h / 2;
                const rx = Math.min(w / 2 - sw / 2 - 8, 170);
                const ry = Math.min(h / 2 - sh / 2 - 8, 220);
                const pos = [[cx, cy + ry], [cx - rx, cy], [cx, cy - ry], [cx + rx, cy]];
                seats.forEach((s, i) => s.position.set(Math.round(pos[i][0] - sw / 2), Math.round(pos[i][1] - sh / 2)));
                center.position.set(cx, cy);
                felt.clear().ellipse(cx, cy, rx * 0.75, ry * 0.7).fill({ color: 0x1b5e3a, alpha: 0.35 }).stroke({ width: 2, color: 0x2e7d4f, alpha: 0.6 });
            },
        };
    },
};
