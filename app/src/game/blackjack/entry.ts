import { defineGame } from '../base/GameEntry';
import { BlackjackGame } from './BlackjackGame';

/** How core starts BlackjackGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new BlackjackGame(settings, host),
    sounds(game: BlackjackGame, play) {
        game.output.on('cardDealt').subscribe(() => play('deal'));
        game.output.on('cardRevealed').subscribe(() => play('flip'));
        game.output.on('betPlaced').subscribe(() => play('chip'));
        game.output.on('roundEnd').subscribe(({ win, payout, bet }) => play(win ? 'win' : payout === bet ? 'notify' : 'lose'));
        game.output.on('gameOver').subscribe(() => play('lose'));
    },
});
