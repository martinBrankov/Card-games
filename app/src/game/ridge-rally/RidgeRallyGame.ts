import type { GameSettings } from '../base/GameEntry';
import type { GameHost } from '../base/GameHost';
import { ExpeditionGame } from '../expeditions/ExpeditionGame';

export class RidgeRallyGame extends ExpeditionGame {
    constructor(settings: GameSettings, host: GameHost) {
        super('jeep', settings, host);
    }
}
