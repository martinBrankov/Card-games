import { defineGame } from '../base/GameEntry';
import { BlockPuzzleGame } from './BlockPuzzleGame';

/** How core starts „Блоков пъзел 10 × 10“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new BlockPuzzleGame(settings, host),
    sounds(game: BlockPuzzleGame, play) {
        game.output.on('placed').subscribe(() => play('click'));
        game.output.on('refused').subscribe(() => play('error'));
        game.output.on('cleared').subscribe(() => play('chip'));
        game.output.on('over').subscribe(() => play('lose'));
    },
});
