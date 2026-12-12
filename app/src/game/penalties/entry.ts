import { defineGame } from '../base/GameEntry';
import { PenaltiesGame } from './PenaltiesGame';

/** How core starts „Дузпи“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new PenaltiesGame(settings, host),
    sounds(game: PenaltiesGame, play) {
        game.output.on('kick').subscribe(() => play('flip'));
        game.output.on('goal').subscribe(({ mine }) => play(mine ? 'win' : 'error'));
        game.output.on('saved').subscribe(() => play('chip'));
        game.output.on('won').subscribe(() => play('win'));
        game.output.on('lost').subscribe(() => play('lose'));
    },
});
