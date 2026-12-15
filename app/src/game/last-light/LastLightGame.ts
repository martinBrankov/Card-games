import type { GameSettings } from '../base/GameEntry';
import type { GameHost } from '../base/GameHost';
import { ExpeditionGame } from '../expeditions/ExpeditionGame';

export class LastLightGame extends ExpeditionGame {
    constructor(settings: GameSettings, host: GameHost) {
        super('city', settings, host);
    }
}
