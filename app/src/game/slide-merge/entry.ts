import { defineGame } from '../base/GameEntry';
import { SlideMergeGame } from './SlideMergeGame';

/** How core starts SlideMergeGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new SlideMergeGame(settings, host),
    sounds(game: SlideMergeGame, play) {
        game.output.on('slid').subscribe(({ merges }) => merges === 0 && play('click'));
        game.output.on('merged').subscribe(({ level }) => play(level >= 8 ? 'win' : 'chip'));
        game.output.on('blocked').subscribe(() => play('error'));
        game.output.on('reached').subscribe(() => play('win'));
        game.output.on('over').subscribe(({ record }) => play(record ? 'win' : 'lose'));
    },
});
