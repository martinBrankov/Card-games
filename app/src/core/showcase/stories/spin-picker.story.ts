import { Container } from 'pixi.js';
import { SpinPicker } from '../../../components';
import { caption, column, fit } from '../ui';
import type { Story } from '../types';

/** Where the cue's tip meets the cue ball (snooker's spin): drag the red point; near the middle it snaps there. */
export const spinPickerStory: Story = {
    id: 'spin-picker',
    name: 'SpinPicker',
    group: 'Игри',
    create({ create, action }) {
        const view = new Container();
        const picker = create(SpinPicker, { id: 'spin', size: 96 });
        const shown = create(SpinPicker, { size: 64, interactive: false, spin: { x: 0.5, y: -0.6 } });
        const height = column(view, [caption('Премести точката (фалц)'), picker, 14, caption('Само показва: долен десен фалц'), shown]);
        picker.output.on('spin').subscribe((spin) => shown.commands.emit('setSpin', spin));
        action('Горен', () => picker.commands.emit('setSpin', { x: 0, y: 1 }));
        action('Долен', () => picker.commands.emit('setSpin', { x: 0, y: -1 }));
        action('Среда', () => picker.commands.emit('setSpin', { x: 0, y: 0 }));
        return { view, layout: (w, h) => fit(view, w, h, 120, height) };
    },
};
