import { defineGame } from '../base/GameEntry';
import { GoGame } from './GoGame';

/** How core starts GoGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new GoGame(settings, host),
    sounds(game: GoGame, play) {
        game.output.on('played').subscribe(({ captured }) => play(captured ? 'chip' : 'click'));
        game.output.on('illegal').subscribe(() => play('error'));
        game.output.on('passed').subscribe(() => play('notify'));
        game.output.on('over').subscribe(({ result }) => play(result === 'won' ? 'win' : 'lose'));
    },
});
