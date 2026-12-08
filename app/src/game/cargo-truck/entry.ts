import { defineGame } from '../base/GameEntry';
import { CargoTruckGame } from './CargoTruckGame';

/** How core starts CargoTruckGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new CargoTruckGame(settings, host),
    sounds(game: CargoTruckGame, play) {
        game.output.on('lost').subscribe(() => play('chip'));
        game.output.on('won').subscribe(() => play('win'));
        game.output.on('failed').subscribe(() => play('lose'));
    },
});
