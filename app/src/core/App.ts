import { Texture } from 'pixi.js';
import { dialogCrest } from './dialogCrest';
import { ActionBar, Modal } from '../components';
import { Button, DEFAULT_THEME, SignalBus, TextInput, pixiAssets } from '../elements';
import { Injector } from './di/Injector';
import { APP_BUS, ASSETS, DIALOG_CREST, KEYBOARD, MODALS, NETWORK, OVERLAY, SCREEN, SOUND, STAGE, THEME, TOASTS } from './di/tokens';
import { Stage } from './Stage';
import { controlRightInset, mountSceneControls } from './SceneControls';
import { NetworkClient } from './net/NetworkClient';
import { installMockGame } from './net/mockGame';
import { Sound } from './Sound';
import { UpdateChecker } from './UpdateChecker';
import { KeyboardService, ModalService, ToastService } from './services';
import { Showcase } from './showcase/Showcase';
import { stories } from './showcase/stories';
import { GAMES, gameInfo } from './game/catalog';
import { launchGame, type AnyGame } from './game/launch';
import type { GoogleAds } from './ads/GoogleAds';

/** Values of a game dialog's buttons that begin the next round – a natural break for an ad. */
const NEXT_ROUND = new Set(['new', 'restart', 'next']);

export interface AppOptions {
    /** Element that receives the Pixi canvas. */
    stageHost: HTMLElement;
    /** Showcase DOM parts. */
    toolbar: HTMLElement;
    actions: HTMLElement;
    log: HTMLElement;
    /** Real backend URL; null = mock server. */
    wsUrl: string | null;
}

export interface PlayOptions {
    /** Height reserved for floating page controls. Backgrounds still fill the canvas. */
    topInset?: () => number;
    linkMenu?: (open: () => void) => void;
    controls?: HTMLElement;
    /** Element that receives the Pixi canvas. */
    stageHost: HTMLElement;
    /** Game id from the catalog (unknown ids open the first game). */
    game: string | null;
    /** Asset pack; null = the game's default. */
    pack: string | null;
    /** Google's full-screen ads between rounds (play.html); left out = none. */
    ads?: GoogleAds;
}

/**
 * Core: builds the app. It is the only package that knows elements, components and services,
 * and wires them together through the Injector and the app signal bus.
 */
export class App {
    readonly injector = new Injector();
    stage!: Stage;

    static async start(options: AppOptions): Promise<App> {
        const app = new App();
        await app.boot(options);
        return app;
    }

    /** Only one game, full screen (play.html). */
    static async play(options: PlayOptions): Promise<{ app: App; game: AnyGame }> {
        const app = new App();
        const game = await app.bootGame(options);
        return { app, game };
    }

    private async bootGame({ stageHost, game, pack, topInset, linkMenu, controls, ads }: PlayOptions): Promise<AnyGame> {
        // Google answers about the preroll while the stage and the game's code load.
        const preroll = ads?.preroll();
        this.stage = await Stage.create(stageHost);
        this.registerServices(null);
        const crest = Texture.from(dialogCrest(() => {
            if (!crest.destroyed) crest.source.update();
        }), true);
        crest.source.autoGenerateMipmaps = true;
        this.injector.value(DIALOG_CREST, crest);
        this.stage.root.once('destroyed', () => crest.destroy(true));
        this.wireSounds();
        const info = gameInfo(game ?? '') ?? GAMES[0];
        if (ads?.enabled) this.wireAds(ads, info.id);
        const launched = await launchGame(info.id, this.injector.child(), { pack });
        this.stage.root.addChild(launched.host.view);
        this.stage.onResize((w, h) => launched.host.resize(w, h, topInset?.(),
            controls && info.id === 'belot' ? controlRightInset(controls, this.stage) : undefined));
        this.startUpdateChecker();
        Object.assign(globalThis, { app: this, stage: this.stage, game: launched.game, bus: this.injector.get(APP_BUS) });
        await preroll;
        await launched.game.start();
        const view = launched.host.view;
        await Promise.all(launched.host.content.children.map(part => 'sceneReady' in part ? part.sceneReady : undefined));
        const bars = launched.host.content.children.filter((part): part is ActionBar => part instanceof ActionBar);
        const menu = bars.find((bar) => bar.singleActionId === 'MENU');
        if (linkMenu) {
            linkMenu(() => {
                if (controls?.inert || view.children.some(part => part instanceof Modal)) return;
                if (menu && !menu.destroyed) menu.commands.emit('openMenu');
                else {
                    const { game, host } = launched;
                    host.openRulesMenu(info.name, game.canRestartFromMenu ? () => game.commands.emit('restart') : undefined);
                }
            });
            if (menu) menu.visible = false;
            // Tabla has a second shortcut to the same menu.
            for (const bar of bars) if (bar.singleActionId === 'SETTINGS') bar.visible = false;
        }
        if (controls) await mountSceneControls(controls, view, launched.host.content, this.stage, info.name);
        return launched.game;
    }

    private async boot(options: AppOptions): Promise<void> {
        this.stage = await Stage.create(options.stageHost);
        this.registerServices(options.wsUrl);
        this.wireSounds();
        this.startShowcase(options);
        this.startUpdateChecker();
        void this.injector.get(NETWORK).connect().catch(() => undefined);
    }

    /** Everything that can be injected. */
    private registerServices(wsUrl: string | null): void {
        const di = this.injector;
        const stage = this.stage;
        di.value(THEME, DEFAULT_THEME)
            .value(ASSETS, pixiAssets)
            .value(STAGE, stage)
            .value(OVERLAY, stage.overlay)
            .value(SCREEN, stage.app.stage)
            .value(APP_BUS, new SignalBus())
            .singleton(NETWORK, () => this.createNetwork(wsUrl))
            .singleton(SOUND, () => new Sound())
            .singleton(KEYBOARD, (inj) => new KeyboardService(inj, stage))
            .singleton(TOASTS, (inj) => new ToastService(inj, stage))
            .singleton(MODALS, (inj) => new ModalService(inj, stage));
        di.get(KEYBOARD); // create the keyboard now, so every TextInput gets registered
    }

    private createNetwork(wsUrl: string | null): NetworkClient {
        const network = new NetworkClient(wsUrl ? { url: wsUrl } : { mock: true, debug: import.meta.env.DEV });
        if (network.mock) installMockGame(network.mock); // fake chat + lobby server
        return network;
    }

    /**
     * Ads at the breaks of a game: while one covers the screen the sound is held and the stage stops;
     * a dialog button that begins the next round („Нова игра“…) may show one. Google hears the mute button.
     */
    private wireAds(ads: GoogleAds, gameId: string): void {
        const sound = this.injector.get(SOUND);
        const ticker = this.stage.ticker;
        ads.sound(!sound.muted);
        sound.onMuteChange((muted) => ads.sound(!muted));
        ads.paused$.subscribe((paused) => {
            sound.hold(paused);
            if (paused) ticker.stop();
            else ticker.start();
        });
        this.injector.onCreate((part) => {
            if (!(part instanceof Modal)) return;
            part.output.on('close').subscribe((value) => {
                if (NEXT_ROUND.has(value)) ads.next(`${gameId}-${value}`);
            });
        });
    }

    /** Click on every button press (keyboard keys included); unlock audio on the first tap. */
    private wireSounds(): void {
        const sound = this.injector.get(SOUND);
        sound.autoUnlock();
        this.injector.onCreate((el) => {
            if (el instanceof Button) el.output.on('press').subscribe(() => sound.play('click'));
            if (el instanceof TextInput) el.output.on('rejected').subscribe(() => sound.play('error'));
        });
    }

    private startShowcase(options: AppOptions): void {
        const showcase = new Showcase(this.injector, this.stage, this.injector.get(NETWORK), this.injector.get(APP_BUS), stories, {
            toolbar: options.toolbar,
            actions: options.actions,
            log: options.log,
        });
        showcase.start();

        const sound = this.injector.get(SOUND);
        const mute = showcase.addToolbarButton(sound.muted ? '🔇' : '🔊', 'Звук', () => (sound.muted = !sound.muted));
        sound.onMuteChange((m) => (mute.textContent = m ? '🔇' : '🔊'));

        const built = new Date(__APP_BUILT_AT__);
        showcase.setInfo(`build ${__APP_VERSION__.slice(0, 7)} · ${built.toTimeString().slice(0, 5)}`);
        Object.assign(globalThis, { app: this, showcase, stage: this.stage, network: this.injector.get(NETWORK), bus: this.injector.get(APP_BUS) });
    }

    /** Reload when a newer build is deployed (not while typing). */
    private startUpdateChecker(): void {
        const keyboard = this.injector.get(KEYBOARD);
        const updater = new UpdateChecker({
            current: __APP_VERSION__,
            canReload: () => keyboard.target === null,
            onUpdate: () => showBanner('Нова версия · обновявам…'),
        });
        updater.start();
    }
}

function showBanner(text: string): void {
    const el = document.createElement('div');
    el.id = 'update-banner';
    el.textContent = text;
    document.body.append(el);
    requestAnimationFrame(() => el.classList.add('show'));
}
