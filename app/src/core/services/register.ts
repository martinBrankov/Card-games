import { Texture } from 'pixi.js';
import { DEFAULT_THEME, SignalBus, pixiAssets } from '../../elements';
import { CLASSIC_LOOK, type UiLook } from '../../elements/base/look';
import { dialogCrest } from '../dialogCrest';
import type { Injector } from '../di/Injector';
import { APP_BUS, ASSETS, DIALOG_CREST, KEYBOARD, MODALS, NETWORK, OVERLAY, SCREEN, SOUND, STAGE, THEME, TOASTS } from '../di/tokens';
import type { NetworkClient } from '../net/NetworkClient';
import type { Sound } from '../Sound';
import type { Stage } from '../Stage';
import { KeyboardService } from './KeyboardService';
import { ModalService } from './ModalService';
import { ToastService } from './ToastService';

export interface CoreServices {
    /** The page's UI material (`pageLook`); every part gets it through the theme. */
    look?: UiLook;
    /** The network client, made when first asked for. */
    network: () => NetworkClient;
    sound: () => Sound;
    /** The gold crest of dialogs (play pages, the design tool); left out = dialogs without it. */
    crest?: boolean;
}

/**
 * Everything that can be injected – one list for every page that builds parts (play.html, the showcase,
 * the design tool), so a part looks and behaves the same in each of them.
 */
export function registerCoreServices(di: Injector, stage: Stage, { look = CLASSIC_LOOK, network, sound, crest = false }: CoreServices): void {
    di.value(THEME, { ...DEFAULT_THEME, look })
        .value(ASSETS, pixiAssets)
        .value(STAGE, stage)
        .value(OVERLAY, stage.overlay)
        .value(SCREEN, stage.app.stage)
        .value(APP_BUS, new SignalBus())
        .singleton(NETWORK, network)
        .singleton(SOUND, sound)
        .singleton(KEYBOARD, (inj) => new KeyboardService(inj, stage))
        .singleton(TOASTS, (inj) => new ToastService(inj, stage))
        .singleton(MODALS, (inj) => new ModalService(inj, stage));
    di.get(KEYBOARD); // create the keyboard now, so every TextInput gets registered
    if (crest) {
        const texture = Texture.from(dialogCrest(() => {
            if (!texture.destroyed) texture.source.update();
        }), true);
        texture.source.autoGenerateMipmaps = true;
        di.value(DIALOG_CREST, texture);
        stage.root.once('destroyed', () => texture.destroy(true));
    }
}
