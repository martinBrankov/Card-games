import { defineGame } from '../base/GameEntry';
import { HoldemGame } from './HoldemGame';

/** How core starts HoldemGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new HoldemGame(settings, host),
    sounds(game: HoldemGame, play) {
        game.output.on('cardDealt').subscribe(() => play('deal'));
        game.output.on('cardRevealed').subscribe(() => play('flip'));
        game.output.on('chipsMoved').subscribe(() => play('chip'));
        game.output.on('handEnd').subscribe(({ win }) => play(win ? 'win' : 'lose'));
        game.output.on('gameOver').subscribe(({ won }) => play(won ? 'win' : 'lose'));
    },
});
