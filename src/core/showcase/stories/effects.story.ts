import { Container } from 'pixi.js';
import { Button, PlayingCard, Slider, Toggle, confetti, flash, floatText, grid, pop, shake } from '../../../elements';
import { SOUND } from '../../di/tokens';
import { SOUND_NAMES } from '../../Sound';
import { caption, column } from '../ui';
import type { Story } from '../types';

const W = 310;

export const effectsStory: Story = {
    id: 'effects',
    name: 'Ефекти и звуци',
    group: 'Ефекти',
    create({ injector, create, log }) {
        const sound = injector.get(SOUND);
        const view = new Container();
        const fx = new Container({ label: 'fx' });

        const card = create(PlayingCard, { card: { rank: 'A', suit: 'H' }, width: 90, interactive: false });
        const cardBox = Object.assign(new Container(), { layoutWidth: 90, layoutHeight: 126 });
        cardBox.addChild(card);
        card.position.set(45, 63);
        const cardPoint = () => fx.toLocal(card.getGlobalPosition());

        const effect = (label: string, run: () => void, variant: 'primary' | 'secondary' | 'danger' = 'secondary', active = true) => {
            const b = create(Button, { texts: { label }, width: 150, variant, active });
            b.output.on('press').subscribe(run);
            return b;
        };
        const effects = [
            effect('Конфети', () => {
                const p = cardPoint();
                void confetti(fx, { x: p.x, y: p.y });
                sound.play('win');
            }, 'primary'),
            effect('Разклати', () => {
                void shake(cardBox);
                sound.play('error');
            }, 'danger'),
            effect('Светни', () => void flash(card)),
            effect('+10 точки', () => {
                const p = cardPoint();
                void floatText(fx, '+10', p.x, p.y - 70);
                sound.play('chip');
            }),
            effect('Pop', () => void pop(card), 'secondary', false),
            effect('Обърни', () => {
                card.commands.emit('flip');
                sound.play('flip');
            }, 'secondary', false),
        ];
        const fxGrid = new Container();
        fxGrid.addChild(...effects);
        Object.assign(fxGrid, grid(effects, { columns: 2, gap: 10 }), { layoutWidth: 310, layoutHeight: 3 * 58 - 10 });

        const sounds = SOUND_NAMES.map((name) => {
            const b = create(Button, { texts: { label: name }, width: 96, height: 40, fontSize: 15, variant: 'secondary', active: false });
            b.output.on('press').subscribe(() => {
                sound.play(name);
                log(`звук: ${name}`);
            });
            return b;
        });
        const soundGrid = new Container();
        soundGrid.addChild(...sounds);
        const sSize = grid(sounds, { columns: 3, gap: 8 });
        Object.assign(soundGrid, { layoutWidth: sSize.width, layoutHeight: sSize.height });

        const mute = create(Toggle, { texts: { label: 'Звук включен' }, width: W, value: !sound.muted });
        mute.output.on('change').subscribe((on) => (sound.muted = !on));
        const offMute = sound.onMuteChange((m) => mute.commands.emit('setValue', !m));
        const volume = create(Slider, { width: W, value: Math.round(sound.volume * 100), format: (v: number) => `${Math.round(v)}%` });
        volume.output.on('change').subscribe((v) => (sound.volume = v / 100));

        const height = column(view, [cardBox, 14, caption('Ефекти'), fxGrid, 14, caption('Звуци (синтезирани, без файлове)'), soundGrid, 6, mute, volume], 8);
        cardBox.x = (W - 90) / 2;
        const root = new Container();
        root.addChild(view, fx);

        return {
            view: root,
            layout(w, h) {
                const scale = Math.min(1, (w - 24) / W, (h - 16) / height);
                view.scale.set(scale);
                view.position.set(Math.round((w - W * scale) / 2), Math.round(Math.max(8, (h - height * scale) / 2)));
            },
            destroy: () => offMute(),
        };
    },
};
