import { defineGame } from '../base/GameEntry';
import { MergeGame } from './MergeGame';

/** How core starts MergeGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new MergeGame(settings, host),
    sounds(game: MergeGame, play) {
        game.output.on('dropped').subscribe(() => play('click'));
        game.output.on('merged').subscribe(({ level }) => play(level >= 7 ? 'win' : 'chip'));
        game.output.on('over').subscribe(({ record }) => play(record ? 'win' : 'lose'));
    },
});
