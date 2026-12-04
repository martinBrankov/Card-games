import { Container } from 'pixi.js';
import { BuildPad, DurabilityMeter, stack, type BuildPadStatus } from '../../../elements';
import { DefenseHud } from '../../../components';
import { caption, column, fit } from '../ui';
import type { Story } from '../types';

const STATUSES: BuildPadStatus[] = ['free', 'open', 'taken', 'blocked'];

export const towerDefenseStory: Story = {
    id: 'tower-defense',
    name: 'BuildPad · DurabilityMeter · DefenseHud',
    group: 'Показване',
    create({ create, log, action }) {
        const view = new Container();
        const pads = STATUSES.map((status) => create(BuildPad, { size: 72, hitSize: 60, status }));
        for (const pad of pads) pad.output.on('tap').subscribe(() => log(`площадка ${pad.status}`));
        const padRow = new Container();
        padRow.addChild(...pads);
        stack(pads, { direction: 'horizontal', gap: 16, align: 'center' });
        pads.forEach((p) => p.position.set(p.x + p.layoutWidth / 2, p.y + p.layoutHeight / 2)); // origin = center

        const meters = [1, 0.6, 0.3, 0.1].map((value) => create(DurabilityMeter, { width: 120, value }));
        const base = create(DurabilityMeter, { width: 120, height: 12, segments: 10, value: 0.7 });
        const hud = create(DefenseHud, { width: 360 });
        hud.commands.emit('setSupplies', 120);
        hud.commands.emit('setWave', { current: 2, total: 5 });
        hud.output.on('pause').subscribe(() => log('пауза'));

        const height = column(view, [
            caption('Площадка: free · open · taken · blocked'), padRow, 40,
            caption('Издръжливост'), ...meters, base, 14,
            caption('HUD'), hud,
        ]);
        let hp = 10;
        action('База −1', () => {
            hp = hp <= 0 ? 10 : hp - 1;
            hud.commands.emit('setBase', hp);
            base.commands.emit('setValue', hp / 10);
        });
        return { view, layout: (w, h) => fit(view, w, h, 360, height + 40), destroy: () => undefined };
    },
};
