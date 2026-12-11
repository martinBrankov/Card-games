import { defineGame } from '../base/GameEntry';
import { CrapsGame } from './CrapsGame';

/** How core starts CrapsGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new CrapsGame(settings, host),
    sounds(game: CrapsGame, play) {
        game.output.on('rolled').subscribe(({ won }) => play(won ? 'win' : 'deal'));
        game.output.on('toggled').subscribe(() => play('chip'));
        game.output.on('denied').subscribe(() => play('error'));
    },
});
