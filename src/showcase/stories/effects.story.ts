import { Container } from 'pixi.js';
import { PlayingCard } from '../../components/PlayingCard';
import { TextButton } from '../../components/button/TextButton';
import { Toggle } from '../../components/Toggle';
import { Slider } from '../../components/Slider';
import { confetti, flash, floatText, pop, shake } from '../../components/effects';
import { grid } from '../../components/layout';
import { SOUND_NAMES, sound } from '../../core/Sound';
import { caption, column } from '../ui';
import type { Story } from '../types';

export const effectsStory: Story = {
    id: 'effects',
    name: 'Ефекти и звуци',
    group: 'Ефекти',
    create({ log }) {
        const view = new Container();
        const fx = new Container({ label: 'fx' }); // confetti / floating text above the content

        const card = new PlayingCard({ rank: 'A', suit: 'H', width: 90 });
        const cardBox = new Container();
        cardBox.addChild(card);
        card.position.set(45, 63);
        Object.assign(cardBox, { layoutWidth: 90, layoutHeight: 126 });

        const cardGlobal = () => fx.toLocal(card.getGlobalPosition());

        const effectButtons = [
            new TextButton({ text: 'Конфети', width: 150, onPress: () => {
                const p = cardGlobal();
                void confetti(fx, { x: p.x, y: p.y });
                sound.play('win');
            } }),
            new TextButton({ text: 'Разклати', width: 150, variant: 'danger', onPress: () => {
                void shake(cardBox);
                sound.play('error');
            } }),
            new TextButton({ text: 'Светни', width: 150, variant: 'secondary', onPress: () => void flash(card) }),
            new TextButton({ text: '+10 точки', width: 150, variant: 'secondary', onPress: () => {
                const p = cardGlobal();
                void floatText(fx, '+10', p.x, p.y - 70);
                sound.play('chip');
            } }),
            new TextButton({ text: 'Pop', width: 150, variant: 'secondary', active: false, onPress: () => void pop(card) }),
            new TextButton({ text: 'Обърни', width: 150, variant: 'secondary', active: false, onPress: () => {
                void card.flip();
                sound.play('flip');
            } }),
        ];
        const fxGrid = new Container();
        fxGrid.addChild(...effectButtons);
        const fxSize = grid(effectButtons, { columns: 2, gap: 10 });
        Object.assign(fxGrid, { layoutWidth: fxSize.width, layoutHeight: fxSize.height });

        const soundButtons = SOUND_NAMES.map(
            (name) =>
                new TextButton({ text: name, width: 96, height: 40, fontSize: 15, variant: 'secondary', active: false, onPress: () => {
                    sound.play(name);
                    log(`звук: ${name}`);
                } }),
        );
        const sGrid = new Container();
        sGrid.addChild(...soundButtons);
        const sSize = grid(soundButtons, { columns: 3, gap: 8 });
        Object.assign(sGrid, { layoutWidth: sSize.width, layoutHeight: sSize.height });

        const mute = new Toggle({ label: 'Звук включен', width: 310, value: !sound.muted, onChange: (v) => (sound.muted = !v) });
        const offMute = sound.onMuteChange((m) => (mute.value = !m));
        const volume = new Slider({ width: 310, value: Math.round(sound.volume * 100), onChange: (v) => (sound.volume = v / 100), format: (v) => `${v}%` });

        const height = column(view, [cardBox, 14, caption('Ефекти'), fxGrid, 14, caption('Звуци (синтезирани, без файлове)'), sGrid, 6, mute, volume], 8);
        const W = 310;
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
            destroy() {
                offMute();
            },
        };
    },
};
