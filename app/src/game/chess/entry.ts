import { defineGame } from '../base/GameEntry';
import { ChessGame } from './ChessGame';

/** How core starts ChessGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new ChessGame(settings, host),
    sounds(game: ChessGame, play) {
        game.output.on('moved').subscribe(({ capture, check }) => play(check ? 'notify' : capture ? 'chip' : 'flip'));
        game.output.on('gameOver').subscribe(({ win, draw }) => play(win ? 'win' : draw ? 'notify' : 'lose'));
    },
});
