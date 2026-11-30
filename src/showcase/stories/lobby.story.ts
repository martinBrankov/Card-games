import { Lobby } from '../../components/Lobby';
import { VirtualKeyboard } from '../../components/input/VirtualKeyboard';
import { TextInput } from '../../components/input/TextInput';
import { sound } from '../../core/Sound';
import type { Story } from '../types';

export const lobbyStory: Story = {
    id: 'lobby',
    name: 'Lobby (стаи)',
    group: 'Мрежа',
    create({ stage, core, log, action }) {
        const keyboard = new VirtualKeyboard({ stage });
        const lobby = new Lobby({
            core,
            stage,
            keyboard,
            width: Math.min(440, stage.width - 16),
            height: stage.height - 16,
            onJoin: (room) => {
                sound.play('win');
                log(`в стая ${room.name} (#${room.code}) · ${room.players}/${room.maxPlayers}`);
            },
        });

        let w = stage.width;
        let h = stage.height;
        let shift = 0;
        const place = () => {
            const lw = Math.min(440, w - 16);
            lobby.setSize(lw, h - 16);
            lobby.position.set(Math.round((w - lw) / 2), 8 - shift);
        };
        // When the code field at the bottom is focused, slide the lobby up above the keyboard
        keyboard.onVisibilityChange = (visible, height) => {
            shift = visible && TextInput.focused?.parent === lobby ? height : 0;
            lobby.y = 8 - shift;
        };

        action('Опресни', () => void lobby.refresh());
        action('Код 482913', () => log('въведи 482913 в полето долу → „Влез“'));
        action('Стая се освободи', () => {
            core.mock?.push('lobby:update', null);
        });

        return {
            view: lobby,
            layout(sw, sh) {
                w = sw;
                h = sh;
                place();
            },
            destroy() {
                TextInput.focused?.blur();
                keyboard.destroy();
                for (const c of [...stage.overlay.children]) if (c.label === 'Modal') c.destroy({ children: true });
            },
        };
    },
};
