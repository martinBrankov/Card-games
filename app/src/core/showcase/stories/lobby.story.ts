import { Lobby } from '../../../components';
import { focusManager } from '../../../elements';
import { KEYBOARD, NETWORK, SOUND, TOASTS } from '../../di/tokens';
import type { Room } from '../../net/protocol';
import { gameInfo } from '../../game/catalog';
import type { Story } from '../types';

/** The Lobby only sends refresh / join / create; this story (core) talks to the server and answers. */
export const lobbyStory: Story = {
    id: 'lobby',
    name: 'Lobby (стаи)',
    group: 'Мрежа',
    create({ injector, create, stage, log, action }) {
        const network = injector.get(NETWORK);
        const toasts = injector.get(TOASTS);
        const sound = injector.get(SOUND);
        const keyboard = injector.get(KEYBOARD);
        const games = ['belot', 'santase', 'poker', 'blackjack'].map((id) => ({ value: id, label: gameInfo(id)?.name ?? id }));
        const lobby = create(Lobby, { id: 'lobby', width: Math.min(440, stage.width - 16), height: stage.height - 16, games });

        const refresh = async () => {
            lobby.commands.emit('setLoading', true);
            try {
                lobby.commands.emit('setRooms', await network.request<Room[]>('lobby:list'));
            } catch (err) {
                toasts.show(`Неуспешно зареждане: ${(err as Error).message}`, 'error');
            } finally {
                lobby.commands.emit('setLoading', false);
            }
        };
        const joined = (room: Room) => {
            sound.play('win');
            toasts.show(`Влезе в „${room.name}“ · код ${room.code}`, 'success');
            log(`в стая ${room.name} · ${room.players}/${room.maxPlayers}`);
        };

        lobby.output.on('refresh').subscribe(() => void refresh());
        lobby.output.on('notice').subscribe((text) => toasts.show(text, 'warning'));
        lobby.output.on('join').subscribe(async (code) => {
            try {
                joined(await network.request<Room>('room:join', { code }));
            } catch (err) {
                toasts.show((err as Error).message, 'error');
            }
        });
        lobby.output.on('create').subscribe(async (req) => {
            try {
                joined(await network.request<Room>('room:create', req));
            } catch (err) {
                toasts.show((err as Error).message, 'error');
            }
        });
        const pushes = network.messages('lobby:update').subscribe(() => void refresh());
        void refresh();

        // Slide the lobby up when the keyboard opens for its code field (at the bottom)
        let shift = 0;
        const kb = keyboard.visibility$.subscribe(({ visible, height }) => {
            shift = visible && keyboard.target?.id === `${lobby.id}-code` ? height : 0;
            lobby.y = 8 - shift;
        });

        action('Опресни', () => void refresh());
        action('Код 482913', () => log('въведи 482913 в полето долу → „Влез“'));
        action('Стая се освободи', () => network.mock?.push('lobby:update', null));

        return {
            view: lobby,
            layout(w, h) {
                const lw = Math.min(440, w - 16);
                lobby.commands.emit('setSize', { width: lw, height: h - 16 });
                lobby.position.set(Math.round((w - lw) / 2), 8 - shift);
            },
            destroy() {
                pushes.unsubscribe();
                kb.unsubscribe();
                focusManager.blurAll();
            },
        };
    },
};
