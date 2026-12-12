import { defineGame } from '../base/GameEntry';
import { BowlingGame } from './BowlingGame';

/** How core starts „Боулинг“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new BowlingGame(settings, host),
    sounds(game: BowlingGame, play) {
        game.output.on('rolled').subscribe(() => play('flip'));
        game.output.on('pins').subscribe((n) => n > 0 && play('chip'));
        game.output.on('strike').subscribe(() => play('win'));
        game.output.on('over').subscribe(() => play('notify'));
    },
});
