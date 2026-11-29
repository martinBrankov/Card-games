import { Container } from 'pixi.js';
import { Button } from '../../components/Button';
import type { Story } from '../types';

export const buttonStory: Story = {
    id: 'button',
    name: 'Button',
    create({ log, action }) {
        const view = new Container();
        let presses = 0;

        const primary = new Button({ label: 'Играй', onPress: () => log(`Играй натиснат (${++presses})`) });
        const secondary = new Button({ label: 'Настройки', variant: 'secondary', onPress: () => log('Настройки') });
        const danger = new Button({ label: 'Изход', variant: 'danger', onPress: () => log('Изход') });
        const disabled = new Button({ label: 'Изключен', disabled: true });

        [primary, secondary, danger, disabled].forEach((b, i) => {
            b.y = i * 76;
            view.addChild(b);
        });

        action('Вкл/изкл', () => {
            disabled.disabled = !disabled.disabled;
            disabled.caption = disabled.disabled ? 'Изключен' : 'Включен';
            log(`disabled = ${disabled.disabled}`);
        });

        return {
            view,
            layout(w, h) {
                view.position.set(Math.round((w - 180) / 2), Math.round((h - view.height) / 2));
            },
        };
    },
};
