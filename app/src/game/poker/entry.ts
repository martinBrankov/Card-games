import { defineGame } from '../base/GameEntry';
import { PokerGame } from './PokerGame';

/** How core starts PokerGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new PokerGame(settings, host),
    sounds(game: PokerGame, play) {
        game.output.on('handStarted').subscribe(() => play('deal'));
        game.output.on('chipsBet').subscribe(() => play('chip'));
        game.output.on('handEnd').subscribe(({ win }) => play(win ? 'win' : 'lose'));
        game.output.on('gameOver').subscribe(({ win }) => play(win ? 'win' : 'lose'));
    },
});
