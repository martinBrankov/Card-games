import { defineGame } from '../base/GameEntry';
import { ReversiGame } from './ReversiGame';

/** How core starts ReversiGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new ReversiGame(settings, host),
    sounds(game: ReversiGame, play) {
        game.output.on('played').subscribe(() => play('flip'));
        game.output.on('passed').subscribe(() => play('notify'));
        game.output.on('over').subscribe(({ result }) => play(result === 'won' ? 'win' : result === 'lost' ? 'lose' : 'notify'));
    },
});
