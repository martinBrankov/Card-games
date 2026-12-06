import { defineGame } from '../base/GameEntry';
import { LaddersGame } from './LaddersGame';

/** How core starts LaddersGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new LaddersGame(settings, host),
    sounds(game: LaddersGame, play) {
        game.output.on('rolled').subscribe(() => play('deal'));
        game.output.on('climbed').subscribe(() => play('chip'));
        game.output.on('slid').subscribe(() => play('error'));
        game.output.on('won').subscribe(({ you }) => play(you ? 'win' : 'lose'));
    },
});
