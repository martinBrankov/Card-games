import { defineGame } from '../base/GameEntry';
import { XiangqiGame } from './XiangqiGame';

/** How core starts „Китайски шах“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new XiangqiGame(settings, host),
    sounds(game: XiangqiGame, play) {
        game.output.on('moved').subscribe(({ captured, check }) => play(check ? 'error' : captured ? 'chip' : 'click'));
        game.output.on('over').subscribe(({ result }) => play(result === 'won' ? 'win' : result === 'lost' ? 'lose' : 'click'));
    },
});
