import { ActionBar, Modal } from '../components';
import { Button, TextInput } from '../elements';
import { CLASSIC_LOOK, type UiLook } from '../elements/base/look';
import { Injector } from './di/Injector';
import { APP_BUS, KEYBOARD, NETWORK, SOUND } from './di/tokens';
import { Stage } from './Stage';
import { controlRightInset, mountSceneControls } from './SceneControls';
import { NetworkClient } from './net/NetworkClient';
import { installMockGame } from './net/mockGame';
import { Sound } from './Sound';
import { UpdateChecker } from './UpdateChecker';
import { registerCoreServices } from './services/register';
import { Showcase } from './showcase/Showcase';
import { stories } from './showcase/stories';
import { GAMES, gameInfo } from './game/catalog';
import type { SignalBus } from '../components';
import { launchGame, type AnyGame } from './game/launch';
import type { PictureQueue } from './game/PictureQueue';
import { SceneGate } from './game/SceneGate';
import type { GameAds } from './ads/GoogleAds';
import { actionBreak, atServer, dialogBreak } from './ads/roundBreaks';

/** The buttons that may cost coins; the games know nothing of it. */
export type Help = 'HINT' | 'UNDO';
/** True = it goes on at once; false = the page asks the player and calls `go` when it may. */
export type HelpGate = (help: Help, go: () => void) => boolean;
const isHelp = (action: unknown): action is Help => action === 'HINT' || action === 'UNDO';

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
    linkMenu?: (open: () => void, restart?: () => void) => void;
    controls?: HTMLElement;
    /** Element that receives the Pixi canvas. */
    stageHost: HTMLElement;
    /** Game id from the catalog (unknown ids open the first game). */
    game: string | null;
    /** Asset pack; null = the game's default. */
    pack: string | null;
    /** Only watch the table with this code. */
    watch?: string | null;
    /** Full-screen ads between rounds (play.html: Google's or ours); left out = none. */
    ads?: GameAds;
    /** Gamuko Coins (play.html): asked when „Подсказка“ or „Върни“ is pressed. Left out = they are free. */
    help?: HelpGate;
    /** The page's UI material (`pageLook`): every part gets it through the theme. Left out = classic. */
    look?: UiLook;
    /** The page's pictures by priority: the first screen, then the rest behind the game. Left out = every pack is loaded whole. */
    pictures?: PictureQueue;
    /** The scene the player went to is still loading: the page shows its loader over the last one. */
    onBusy?: (busy: boolean) => void;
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

    private async bootGame({ stageHost, game, pack, topInset, linkMenu, controls, ads, help, look = CLASSIC_LOOK, pictures, onBusy, watch }: PlayOptions): Promise<AnyGame> {
        // Google answers about the preroll while the stage and the game's code load.
        const preroll = ads?.preroll();
        this.stage = await Stage.create(stageHost, { backdrops: Boolean(look.glass || look.table) });
        this.registerServices(null, look, true);
        this.wireSounds();
        const info = gameInfo(game ?? '') ?? GAMES[0];
        if (ads?.enabled) this.wireAds(ads, info.id);
        if (help) this.wireHelp(help);
        const gate = pictures ? new SceneGate(this.stage.app.stage, this.stage.ticker, onBusy ?? (() => undefined)) : null;
        if (gate) this.stage.drawWhen(gate.pass);
        const launched = await launchGame(info.id, this.injector.child(), { pack, watch, pageMenu: Boolean(linkMenu || watch), priority: pictures && gate ? { pictures, gate } : null });
        if (ads?.enabled) {
            launched.host.covered = () => ads.covering;
            launched.host.onLevelBreak = () => ads.next(`${info.id}-next`, atServer(location.search));
        }
        this.stage.root.addChild(launched.host.view);
        this.stage.onResize((w, h) => launched.host.resize(w, h, topInset?.(),
            controls ? controlRightInset(controls, this.stage, look) : undefined));
        exposeForChecks({ app: this, stage: this.stage, game: launched.game, bus: this.injector.get(APP_BUS) });
        await preroll;
        await launched.game.start();
        const view = launched.host.view;
        await launched.host.sceneReady();
        if (linkMenu) {
            // The page's menu button: the game's own menu (`Game.useMenu`), else the host's shared one.
            const { game, host } = launched;
            const blocked = () => controls?.inert || view.children.some(part => part instanceof Modal);
            const restart = () => game.commands.emit('restart');
            linkMenu(() => {
                if (blocked()) return;
                if (game.hasMenu) game.commands.send({ type: 'menu', payload: undefined });
                else host.openRulesMenu(info.name, game.canRestartFromMenu ? restart : undefined);
            }, game.hasMenu || !game.canRestartFromMenu || atServer(location.search) ? undefined : () => {
                if (blocked() || !game.canRestartFromMenu) return;
                ads?.next(info.id + '-restart');
                restart();
            });
        }
        if (controls) await mountSceneControls(controls, view, launched.host.content, this.stage, info.name, look);
        if (gate && pictures) {
            // Two frames: the logic has drawn its first state and asked for its models.
            for (let i = 0; i < 2; i++) {
                await new Promise((resolve) => requestAnimationFrame(resolve));
                await gate.clear();
            }
            pictures.open();
        }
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

    /** Everything that can be injected (`registerCoreServices`). */
    private registerServices(wsUrl: string | null, look: UiLook = CLASSIC_LOOK, crest = false): void {
        registerCoreServices(this.injector, this.stage, { look, crest, network: () => this.createNetwork(wsUrl), sound: () => new Sound() });
    }

    private createNetwork(wsUrl: string | null): NetworkClient {
        const network = new NetworkClient(wsUrl ? { url: wsUrl } : { mock: true, debug: import.meta.env.DEV });
        if (network.mock) installMockGame(network.mock); // fake chat + lobby server
        return network;
    }

    /**
     * Ads at the breaks of a game: while one covers the screen the sound is held and the stage stops;
     * a button that begins the next level or round (`roundBreaks.ts`) may show one. None at a table with other people:
     * they would wait. Google hears the mute button.
     */
    private wireAds(ads: GameAds, gameId: string): void {
        const sound = this.injector.get(SOUND);
        const ticker = this.stage.ticker;
        ads.sound(!sound.muted);
        sound.onMuteChange((muted) => ads.sound(!muted));
        ads.paused$.subscribe((paused) => {
            sound.hold(paused);
            if (paused) ticker.stop();
            else ticker.start();
        });
        const online = atServer(location.search);
        const offer = (name: string) => ads.next(`${gameId}-${name}`, online);
        this.injector.onCreate((part) => {
            if (part instanceof Modal) part.output.on('close').subscribe((value) => dialogBreak(value) && offer(value.split(':')[0]));
            const { output } = part as { output?: SignalBus<{ action: unknown }> };
            output?.on('action').subscribe((action) => actionBreak(gameId, action) && offer(typeof action === 'string' ? action.toLowerCase() : 'next'));
        });
    }

    private wireHelp(help: HelpGate): void {
        this.injector.onCreate((part) => {
            if (!(part instanceof ActionBar)) return;
            const bus = part.output;
            let paid = false;
            bus.gate = (signal) => paid || signal.type !== 'action' || !isHelp(signal.payload) || help(signal.payload, () => {
                paid = true;
                bus.send(signal);
                paid = false;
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
        exposeForChecks({ app: this, showcase, stage: this.stage, network: this.injector.get(NETWORK), bus: this.injector.get(APP_BUS) });
    }

    /** The showcase reloads when a newer build is deployed (not while typing). A game never does: the next one opened is the new version. */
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

/**
 * Handles for the checks and for debugging (`globalThis.game` …): only in an automated browser (Playwright –
 * the smoke test, shot.py) or with `?debug`, so a player's console cannot reach the running game.
 */
function exposeForChecks(handles: object): void {
    const automated = Boolean(globalThis.navigator?.webdriver);
    const asked = new URLSearchParams(globalThis.location?.search ?? '').has('debug');
    if (automated || asked) Object.assign(globalThis, handles);
}
