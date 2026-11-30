import { Container } from 'pixi.js';
import { ScoreBoard } from '../../components/cards/ScoreBoard';
import { fit } from '../ui';
import type { Story } from '../types';

export const scoreBoardStory: Story = {
    id: 'scoreboard',
    name: 'ScoreBoard',
    group: 'Карти',
    create({ log, action }) {
        const view = new Container();
        const board = new ScoreBoard({ players: ['Мартин', 'Иван', 'Мария', 'Георги'], title: 'Белот – точки', width: 340 });
        view.addChild(board);

        const round = () => {
            // two teams in Belot: 0+2 vs 1+3, the round winner takes most of 162
            const a = Math.round(Math.random() * 16) * 10;
            const b = 160 - a;
            const pts = [a, b, 0, 0].map((p) => (p < 30 ? 0 : p));
            board.addRound(pts);
            log(`рунд ${board.roundCount}: ${pts.join(' / ')} → ${board.scores.join(' / ')}`);
        };
        for (let i = 0; i < 3; i++) round();

        action('Нов рунд', round);
        action('+5 рунда', () => {
            for (let i = 0; i < 5; i++) round();
        });
        action('Нулирай', () => board.reset());

        return { view, layout: (w, h) => fit(view, w, h, board.layoutWidth, board.layoutHeight) };
    },
};
