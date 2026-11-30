import { BlackjackGame } from '../../../game';
import { APP_BUS, SOUND } from '../../di/tokens';
import { ContainerGameHost } from '../../game';
import type { Story } from '../types';

/**
 * A whole game: core gives it a host (DI scope + asset loading + scene),
 * the game builds its components and runs its state machine.
 * Core only listens to the game's output (sounds, log).
 */
export const blackjackStory: Story = {
    id: 'blackjack',
    name: 'Блекджек',
    group: 'Игри',
    create({ injector, log, action }) {
        const host = new ContainerGameHost(injector);
        const game = new BlackjackGame({ id: 'blackjack' }, host).connect(injector.get(APP_BUS));
        const sound = injector.get(SOUND);

        game.output.on('cardDealt').subscribe(() => sound.play('deal'));
        game.output.on('cardRevealed').subscribe(() => sound.play('flip'));
        game.output.on('betPlaced').subscribe(() => sound.play('chip'));
        game.output.on('roundEnd').subscribe(({ win, payout, bet }) => sound.play(win ? 'win' : payout === bet ? 'notify' : 'lose'));
        game.output.on('gameOver').subscribe(() => sound.play('lose'));

        log('зареждам асетите…');
        game.start().then(
            () => log('играта тръгна'),
            (error: unknown) => log(`грешка: ${String(error)}`),
        );

        action('Нова игра', () => game.commands.emit('restart'));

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
