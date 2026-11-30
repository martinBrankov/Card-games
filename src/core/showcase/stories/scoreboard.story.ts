import { Container } from 'pixi.js';
import { ScoreBoard } from '../../../components';
import { fit } from '../ui';
import type { Story } from '../types';

export const scoreBoardStory: Story = {
    id: 'scoreboard',
    name: 'ScoreBoard',
    group: 'Карти',
    create({ create, log, action }) {
        const view = new Container();
        const board = create(ScoreBoard, { id: 'scoreboard', players: ['Мартин', 'Иван', 'Мария', 'Георги'], texts: { title: 'Белот – точки' }, width: 340 });
        view.addChild(board);
        board.output.on('totals').subscribe((t) => t.some((v) => v > 0) && log(`общо: ${t.join(' / ')}`));

        const round = () => {
            const a = Math.round(Math.random() * 16) * 10;
            board.commands.emit('addRound', [a, 160 - a, 0, 0].map((p) => (p < 30 ? 0 : p)));
        };
        for (let i = 0; i < 3; i++) round();

        action('Нов рунд', round);
        action('+5 рунда', () => {
            for (let i = 0; i < 5; i++) round();
        });
        action('Нулирай', () => board.commands.emit('reset'));

        return { view, layout: (w, h) => fit(view, w, h, board.layoutWidth, board.layoutHeight) };
    },
};
