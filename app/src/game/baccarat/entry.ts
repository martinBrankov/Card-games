import { defineGame } from '../base/GameEntry';
import { BaccaratGame } from './BaccaratGame';

/** How core starts BaccaratGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new BaccaratGame(settings, host),
    sounds(game: BaccaratGame, play) {
        game.output.on('cardDealt').subscribe(() => play('deal'));
        game.output.on('betPlaced').subscribe(() => play('chip'));
        game.output.on('roundEnd').subscribe(({ win, payout }) => play(win ? 'win' : payout > 0 ? 'notify' : 'lose'));
        game.output.on('gameOver').subscribe(() => play('lose'));
    },
});
