import { defineGame } from '../base/GameEntry';
import { VideoPokerGame } from './VideoPokerGame';

/** How core starts VideoPokerGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new VideoPokerGame(settings, host),
    sounds(game: VideoPokerGame, play) {
        game.output.on('dealt').subscribe(() => play('deal'));
        game.output.on('drawn').subscribe(({ win }) => play(win > 0 ? 'win' : 'flip'));
        game.output.on('denied').subscribe(() => play('error'));
        game.output.on('broke').subscribe(() => play('lose'));
    },
});
