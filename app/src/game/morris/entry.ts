import { defineGame } from '../base/GameEntry';
import { MorrisGame } from './MorrisGame';

/** How core starts MorrisGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new MorrisGame(settings, host),
    sounds(game: MorrisGame, play) {
        game.output.on('moved').subscribe(({ mill }) => play(mill ? 'notify' : 'flip'));
        game.output.on('removed').subscribe(() => play('chip'));
        game.output.on('gameOver').subscribe(({ win, draw }) => play(win ? 'win' : draw ? 'notify' : 'lose'));
    },
});
