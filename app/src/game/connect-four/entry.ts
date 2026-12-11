import { defineGame } from '../base/GameEntry';
import { ConnectFourGame } from './ConnectFourGame';

/** How core starts „Четири в редица“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new ConnectFourGame(settings, host),
    sounds(game: ConnectFourGame, play) {
        game.output.on('played').subscribe(() => play('chip'));
        game.output.on('over').subscribe(({ result }) => play(result === 'won' ? 'win' : result === 'lost' ? 'lose' : 'click'));
    },
});
