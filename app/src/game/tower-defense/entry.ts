import { defineGame } from '../base/GameEntry';
import { MoonGateGame } from './MoonGateGame';

/** How core starts „Пазители на Лунната порта“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new MoonGateGame(settings, host),
    sounds(game: MoonGateGame, play) {
        game.output.on('built').subscribe(() => play('chip'));
        game.output.on('denied').subscribe(() => play('error'));
        game.output.on('waveStarted').subscribe(() => play('deal'));
        game.output.on('killed').subscribe(() => play('flip'));
        game.output.on('leaked').subscribe(() => play('lose'));
        game.output.on('gameOver').subscribe(({ win }) => play(win ? 'win' : 'lose'));
    },
});
