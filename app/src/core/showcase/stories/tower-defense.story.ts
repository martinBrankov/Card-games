import { Container } from 'pixi.js';
import { BuildPad, DurabilityMeter, stack, type BuildPadStatus } from '../../../elements';
import { BuildMenu, DefenseHud } from '../../../components';
import { caption, column, fit } from '../ui';
import type { Story } from '../types';

const STATUSES: BuildPadStatus[] = ['free', 'open', 'taken', 'blocked'];

export const towerDefenseStory: Story = {
    id: 'tower-defense',
    name: 'BuildPad · DurabilityMeter · DefenseHud · BuildMenu',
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

        const menu = create(BuildMenu, {
            width: 360,
            items: [
                { id: 'obelisk', picture: null, texts: { name: 'Лунен обелиск', cost: '35', effect: '12 щета · 0,7 s', range: '2,5 кл.' } },
                { id: 'lantern', picture: null, texts: { name: 'Скрежен фенер', cost: '45', effect: '5 щ. · −35% · 1 s', range: '2 кл.' } },
                { id: 'bloom', picture: null, texts: { name: 'Трънен цвят', cost: '55', effect: '9 щ. по площ · 1,2 s', range: '2 кл.' } },
            ],
        });
        let chosen: string | null = null;
        menu.output.on('pick').subscribe((id) => {
            chosen = chosen === id ? null : id;
            menu.commands.emit('setSelected', chosen);
            log(`кула ${chosen ?? '—'}`);
        });
        menu.commands.emit('setShort', ['bloom']);

        const height = column(view, [
            caption('Площадка: free · open · taken · blocked'), padRow, 40,
            caption('Издръжливост'), ...meters, base, 14,
            caption('HUD'), hud, 20,
            caption('BuildMenu (BuildOption ×3)'), menu,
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
