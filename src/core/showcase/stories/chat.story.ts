import { ChatPanel, type ChatMessage } from '../../../components';
import { focusManager } from '../../../elements';
import { KEYBOARD, NETWORK, SOUND } from '../../di/tokens';
import type { Story } from '../types';

const ME = 'Мартин';

/** ChatPanel ⇄ network, wired here: `send` → chat:send, push chat:message → `addMessage`. */
export const chatStory: Story = {
    id: 'chat',
    name: 'Chat (през WebSocket)',
    group: 'Мрежа',
    create({ injector, create, stage, action }) {
        const network = injector.get(NETWORK);
        const keyboard = injector.get(KEYBOARD);
        const sound = injector.get(SOUND);
        const chat = create(ChatPanel, { id: 'chat', me: ME, width: Math.min(420, stage.width - 16), height: stage.height - 16 });

        chat.output.on('send').subscribe((text) => network.send('chat:send', { from: ME, text }));
        chat.output.on('received').subscribe(() => sound.play('notify'));
        const incoming = network.messages<ChatMessage>('chat:message').subscribe((m) => chat.commands.emit('addMessage', m));
        chat.commands.emit('addSystem', 'Влезе в стая „Вечерен белот“');

        let w = stage.width;
        let h = stage.height;
        let kb = 0;
        const place = () => {
            const cw = Math.min(420, w - 16);
            chat.commands.emit('setSize', { width: cw, height: h - 16 - kb });
            chat.position.set(Math.round((w - cw) / 2), 8);
        };
        const kbSub = keyboard.visibility$.subscribe(({ visible, height }) => {
            kb = visible ? height : 0;
            place();
        });

        action('Съобщение от Иван', () => network.mock?.push('chat:message', { from: 'Иван', text: 'Здрасти! Готов ли си за игра?', ts: Date.now() }));
        action('Системно', () => chat.commands.emit('addSystem', 'Георги излезе от стаята'));
        action('Дълго', () => network.send('chat:send', { from: ME, text: 'Това е по-дълго съобщение, за да се види как текстът се пренася на няколко реда в балончето и как се скролва списъкът.' }));

        return {
            view: chat,
            layout(sw, sh) {
                w = sw;
                h = sh;
                place();
            },
            destroy() {
                incoming.unsubscribe();
                kbSub.unsubscribe();
                focusManager.blurAll();
            },
        };
    },
};
