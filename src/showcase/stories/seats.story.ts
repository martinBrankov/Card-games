import { Container, Graphics } from 'pixi.js';
import { PlayerSeat } from '../../components/cards/PlayerSeat';
import { TurnTimer } from '../../components/cards/TurnTimer';
import type { Story } from '../types';

const TURN_MS = 8000;

export const seatsStory: Story = {
    id: 'seats',
    name: 'PlayerSeat · TurnTimer',
    group: 'Карти',
    create({ log, action }) {
        const view = new Container();
        const table = new Graphics();

        const seats = [
            new PlayerSeat({ name: 'Мартин', cardCount: 8, score: 42, online: true }),
            new PlayerSeat({ name: 'Иван', cardCount: 8, score: 17, online: true }),
            new PlayerSeat({ name: 'Мария Петрова', cardCount: 7, score: 60, online: false, status: 'Офлайн' }),
            new PlayerSeat({ name: 'Георги', cardCount: 8, score: 35, online: true }),
        ];
        const center = new TurnTimer({ size: 84, onExpire: () => log('времето изтече') });
        view.addChild(table, center, ...seats);

        let turn = -1;
        const next = () => {
            if (turn >= 0) seats[turn].setActive(false);
            turn = (turn + 1) % seats.length;
            seats[turn].setActive(true, TURN_MS);
            center.start(TURN_MS);
            seats.forEach((s, i) => {
                if (i !== 2) s.status = i === turn ? 'Мисли…' : '';
            });
        };
        for (const s of seats) {
            s.onExpire = (seat) => {
                seat.status = 'Пас';
                log(`${seat.avatar.displayName}: времето изтече → пас`);
                setTimeout(() => turn >= 0 && seats[turn] === seat && next(), 600);
            };
        }
        next();

        action('Следващ ход', () => next());
        action('Изиграй карта', () => {
            const s = seats[turn];
            if (s.cardCount > 0) s.cardCount = s.cardCount - 1;
            log(`${s.avatar.displayName} изигра карта`);
            next();
        });
        action('Белот!', () => {
            seats[turn].status = 'Белот!';
        });
        action('Пауза', () => {
            if (center.running) {
                center.pause();
                seats[turn].timer.pause();
            } else {
                center.resume();
                seats[turn].timer.resume();
            }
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
                // bottom = me, then clockwise: left, top, right
                const pos = [
                    [cx, cy + ry],
                    [cx - rx, cy],
                    [cx, cy - ry],
                    [cx + rx, cy],
                ];
                seats.forEach((s, i) => s.position.set(Math.round(pos[i][0] - sw / 2), Math.round(pos[i][1] - sh / 2)));
                center.position.set(cx, cy);
                table
                    .clear()
                    .ellipse(cx, cy, rx * 0.75, ry * 0.7)
                    .fill({ color: 0x1b5e3a, alpha: 0.35 })
                    .stroke({ width: 2, color: 0x2e7d4f, alpha: 0.6 });
            },
        };
    },
};
