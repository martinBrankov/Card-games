import { defineGame } from '../base/GameEntry';
import { HeartsGame } from './HeartsGame';

/** How core starts HeartsGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new HeartsGame(settings, host),
    sounds(game: HeartsGame, play) {
        game.output.on('dealt').subscribe(() => play('deal'));
        game.output.on('passed').subscribe(() => play('flip'));
        game.output.on('cardPlayed').subscribe(() => play('click'));
        game.output.on('trickTaken').subscribe(({ you, points }) => points && play(you ? 'error' : 'chip'));
        game.output.on('gameOver').subscribe(({ win }) => play(win ? 'win' : 'lose'));
    },
});
