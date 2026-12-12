import { defineGame } from '../base/GameEntry';
import { TableTennisGame } from './TableTennisGame';

/** How core starts „Тенис на маса“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new TableTennisGame(settings, host),
    sounds(game: TableTennisGame, play) {
        game.output.on('hit').subscribe(() => play('click'));
        game.output.on('bounce').subscribe(() => play('tick'));
        game.output.on('point').subscribe(({ mine }) => play(mine ? 'chip' : 'error'));
        game.output.on('won').subscribe(() => play('win'));
        game.output.on('lost').subscribe(() => play('lose'));
    },
});
