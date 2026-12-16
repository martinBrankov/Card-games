import { defineGame } from '../base/GameEntry';
import { LaurelPassGame } from './LaurelPassGame';

/** How core starts LaurelPassGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new LaurelPassGame(settings, host),
    sounds(game: LaurelPassGame, play) {
        game.output.on('built').subscribe(() => play('chip'));
        game.output.on('denied').subscribe(() => play('error'));
        game.output.on('waveStarted').subscribe(() => play('checkpoint'));
        game.output.on('killed').subscribe(() => play('flip'));
        game.output.on('leaked').subscribe(() => play('lose'));
        game.output.on('ordered').subscribe(() => play('chip'));
        game.output.on('sold').subscribe(() => play('chip'));
        game.output.on('upgraded').subscribe(() => play('win'));
        game.output.on('retaken').subscribe(() => play('checkpoint'));
        game.output.on('captured').subscribe(() => play('error'));
        game.output.on('destroyed').subscribe(() => play('lose'));
        game.output.on('unitLost').subscribe(() => play('error'));
        game.output.on('gameOver').subscribe(({ win }) => play(win ? 'win' : 'lose'));
    },
});
