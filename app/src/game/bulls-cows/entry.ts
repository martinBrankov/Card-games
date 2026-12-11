import { defineGame } from '../base/GameEntry';
import { BullsCowsGame } from './BullsCowsGame';

/** How core starts „Бикове и крави“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new BullsCowsGame(settings, host),
    sounds(game: BullsCowsGame, play) {
        game.output.on('typed').subscribe(() => play('click'));
        game.output.on('guessed').subscribe(({ bulls, cows }) => play(bulls + cows > 0 ? 'chip' : 'tick'));
        game.output.on('denied').subscribe(() => play('error'));
        game.output.on('over').subscribe(({ result }) => play(result === 'won' ? 'win' : 'lose'));
    },
});
