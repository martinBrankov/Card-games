import { SantaseGame } from '../../../game';
import { APP_BUS, SOUND } from '../../di/tokens';
import { ContainerGameHost } from '../../game';
import type { Story } from '../types';

/** Santase against a bot. Core runs the game and turns its output into sounds. */
export const santaseStory: Story = {
    id: 'santase',
    name: 'Сантасе',
    group: 'Игри',
    create({ injector, log, action }) {
        const host = new ContainerGameHost(injector);
        const game = new SantaseGame({ id: 'santase' }, host).connect(injector.get(APP_BUS));
        const sound = injector.get(SOUND);

        game.output.on('cardDealt').subscribe(() => sound.play('deal'));
        game.output.on('cardPlayed').subscribe(() => sound.play('flip'));
        game.output.on('trickTaken').subscribe(() => sound.play('chip'));
        game.output.on('marriage').subscribe(() => sound.play('notify'));
        game.output.on('handEnd').subscribe(({ win }) => sound.play(win ? 'win' : 'lose'));

        game.start().then(
            () => log('играта тръгна · докосни карта 2 пъти, за да я изиграеш'),
            (error: unknown) => log(`грешка: ${String(error)}`),
        );

        action('Нов мач', () => game.commands.emit('restart'));

        return {
            view: host.view,
            layout: (width, height) => host.resize(width, height),
            destroy() {
                game.destroy();
                host.dispose();
            },
        };
    },
};
