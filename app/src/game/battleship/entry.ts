import { defineGame } from '../base/GameEntry';
import { BattleshipGame } from './BattleshipGame';

/** How core starts BattleshipGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new BattleshipGame(settings, host),
    sounds(game: BattleshipGame, play) {
        game.output.on('treasure').subscribe(event => play(event === 'point' ? 'chip' : event));
        game.output.on('placed').subscribe(({ ok }) => { if (ok) play('flip'); });
        game.output.on('shot').subscribe(({ result }) => play(result === 'miss' ? 'flip' : result === 'hit' ? 'chip' : 'notify'));
        game.output.on('gameOver').subscribe(({ win }) => play(win ? 'win' : 'lose'));
    },
});
