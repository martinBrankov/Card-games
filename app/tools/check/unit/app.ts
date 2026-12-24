/**
 * Core as the play page starts it, without the page: the injector with its services, the packs read from
 * `public/asset-packs` on the disk (a picture is a blank texture of the same name), a silent sound.
 */
import './dom';
import { readFile } from 'node:fs/promises';
import { Assets, Cache, Container, Texture, TextureSource, Ticker } from 'pixi.js';
import { DEFAULT_THEME, SignalBus, pixiAssets } from '../../../src/elements';
import { Injector } from '../../../src/core/di/Injector';
import { APP_BUS, ASSETS, OVERLAY, SCREEN, SOUND, THEME } from '../../../src/core/di/tokens';
import type { GameId } from '../../../src/core/game/catalog';
import { loadPackManifest } from '../../../src/core/game/assetPacks';
import { ContainerGameHost } from '../../../src/core/game/ContainerGameHost';
import { launchGame, type LaunchedGame, type LaunchOptions } from '../../../src/core/game/launch';

declare const __REPO__: string;
export const REPO = __REPO__;

/** The files the app asks for: `asset-packs/…` from the disk, anything else is „not found“. */
export const requested: string[] = [];
globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    requested.push(url);
    const file = /asset-packs\/.+/.exec(url.split('?')[0])?.[0];
    try {
        if (!file) throw new Error('not a pack file');
        return new Response(await readFile(`${REPO}/app/public/${file}`));
    } catch {
        return new Response('', { status: 404 });
    }
}) as typeof fetch;

export function blankTexture(label: string, size = 128): Texture {
    return new Texture({ source: new TextureSource({ width: size, height: size, label }), label });
}

/** What the games took from the packs: the pictures and the folders (`…/`) whose files a part reads by name. */
export const taken: string[] = [];
const inPacks = (url: string) => url.replace(/^.*asset-packs\//, '');
const { loadPack, packUrl } = ContainerGameHost.prototype;
ContainerGameHost.prototype.loadPack = async function (request) {
    const loaded = await loadPack.call(this, request);
    const { urls } = await loadPackManifest(request.pack);
    taken.push(...[...loaded.roles].map((role) => inPacks(urls[role])));
    return loaded;
};
ContainerGameHost.prototype.packUrl = function (pack) {
    const folder = packUrl.call(this, pack);
    taken.push(inPacks(folder));
    return folder;
};

Assets.load = (async (wanted: unknown) => {
    const list = (Array.isArray(wanted) ? wanted : [wanted]) as (string | { alias: string; src: string })[];
    const loaded: Record<string, Texture> = {};
    for (const asset of list) {
        const alias = typeof asset === 'string' ? asset : asset.alias;
        if (!Cache.has(alias)) Cache.set(alias, blankTexture(alias));
        loaded[alias] = Cache.get(alias);
    }
    return Array.isArray(wanted) ? loaded : Object.values(loaded)[0];
}) as typeof Assets.load;

export interface TestApp {
    injector: Injector;
    stage: Container;
    /** Every sound a game asked for. */
    sounds: string[];
}

export function testApp(): TestApp {
    const stage = new Container({ label: 'stage' });
    const overlay = stage.addChild(new Container({ label: 'overlay' }));
    const sounds: string[] = [];
    const injector = new Injector();
    injector.value(THEME, { ...DEFAULT_THEME })
        .value(ASSETS, pixiAssets)
        .value(OVERLAY, overlay)
        .value(SCREEN, stage)
        .value(APP_BUS, new SignalBus())
        .value(SOUND, { play: (name: string) => sounds.push(name), ambience() {} } as never);
    return { injector, stage, sounds };
}

export const PHONE = { width: 390, height: 796 };
export const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Waits until `ready()`: a machine under load needs longer than any fixed time. After `ms` the test goes on and its assert says what is missing. */
export async function until(ready: () => boolean, ms = 10_000): Promise<void> {
    const end = Date.now() + ms;
    while (!ready() && Date.now() < end) await sleep(10);
}

/** A game started like on play.html, at phone size. */
export async function startGame(id: string, app = testApp(), options: LaunchOptions = { pageMenu: true }): Promise<LaunchedGame & { app: TestApp }> {
    const launched = await launchGame(id as GameId, app.injector.child(), options);
    app.stage.addChild(launched.host.view);
    launched.host.resize(PHONE.width, PHONE.height, 48);
    await launched.game.start();
    return { ...launched, app };
}

/** What keeps running: timers of Node and listeners of Pixi's shared ticker. */
export function running(): { timers: number; ticker: number } {
    return { timers: process.getActiveResourcesInfo().filter((name) => name === 'Timeout').length, ticker: Ticker.shared.count };
}
