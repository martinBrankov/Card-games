import { defineGame } from '../base/GameEntry';
import { EstatesGame } from './EstatesGame';

/** How core starts „Игра с имоти“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new EstatesGame(settings, host),
    sounds(game: EstatesGame, play) {
        game.output.on('rolled').subscribe(() => play('deal'));
        game.output.on('money').subscribe(({ gained }) => play(gained ? 'chip' : 'tick'));
        game.output.on('over').subscribe(({ result }) => play(result === 'won' ? 'win' : result === 'lost' ? 'lose' : 'click'));
    },
});
