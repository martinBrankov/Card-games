import { ChatPanel } from '../../components/ChatPanel';
import { VirtualKeyboard } from '../../components/input/VirtualKeyboard';
import { TextInput } from '../../components/input/TextInput';
import { sound } from '../../core/Sound';
import type { Story } from '../types';

export const chatStory: Story = {
    id: 'chat',
    name: 'Chat (през WebSocket)',
    group: 'Мрежа',
    create({ stage, core, log, action }) {
        const keyboard = new VirtualKeyboard({ stage });
        const chat = new ChatPanel({
            core,
            me: 'Мартин',
            keyboard,
            width: Math.min(420, stage.width - 16),
            height: stage.height - 16,
            onMessage: (m, mine) => {
                if (!mine && m.from) sound.play('notify');
            },
        });
        chat.addSystem('Влезе в стая „Вечерен белот“');

        let w = stage.width;
        let h = stage.height;
        let kb = 0;
        const place = () => {
            const cw = Math.min(420, w - 16);
            chat.setSize(cw, h - 16 - kb);
            chat.position.set(Math.round((w - cw) / 2), 8);
        };
        keyboard.onVisibilityChange = (visible, height) => {
            kb = visible ? height : 0;
            place();
        };

        action('Съобщение от Иван', () => core.mock?.push('chat:message', { from: 'Иван', text: 'Здрасти! Готов ли си за игра?', ts: Date.now() }));
        action('Системно', () => chat.addSystem('Георги излезе от стаята'));
        action('Дълго', () =>
            core.send('chat:send', {
                from: 'Мартин',
                text: 'Това е по-дълго съобщение, за да се види как текстът се пренася на няколко реда в балончето и как се скролва списъкът.',
            }),
        );
        log('пиши в полето долу; ботовете отговарят понякога');

        return {
            view: chat,
            layout(sw, sh) {
                w = sw;
                h = sh;
                place();
            },
            destroy() {
                TextInput.focused?.blur();
                keyboard.destroy();
            },
        };
    },
};
