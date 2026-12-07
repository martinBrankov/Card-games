import { defineGame } from '../base/GameEntry';
import { PinballGame } from './PinballGame';

/** How core starts PinballGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new PinballGame(settings, host),
    sounds(game: PinballGame, play) {
        game.output.on('flip').subscribe(() => play('click'));
        game.output.on('bump').subscribe(() => play('chip'));
        game.output.on('bonus').subscribe(() => play('win'));
        game.output.on('drained').subscribe(({ last }) => play(last ? 'lose' : 'flip'));
    },
});
