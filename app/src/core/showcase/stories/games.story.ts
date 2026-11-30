import { Container } from 'pixi.js';
import { GAMES, type GameInfo } from '../../game/catalog';
import { loadPackIndex, loadPackManifest } from '../../game/assetPacks';
import { launchGame, type LaunchedGame } from '../../game/launch';
import type { Story } from '../types';

/**
 * One story per finished game. Core launches it (DI scope, asset pack, sounds);
 * the actions restart it or switch to another asset pack.
 */
function gameStory(info: GameInfo): Story {
    return {
        id: info.id,
        name: info.name,
        group: 'Игри',
        create({ injector, log, action }) {
            const view = new Container({ label: `game-story:${info.id}` });
            let running: LaunchedGame | null = null;
            let size = { width: 0, height: 0 };
            let closed = false;

            const run = (pack: string | null) => {
                stop();
                running = launchGame(info.id, injector, { pack });
                view.addChild(running.host.view);
                running.host.resize(size.width, size.height);
                const { game, pack: used } = running;
                game.start().then(
                    () => log(`${info.name} · пакет „${used}“`),
                    (error: unknown) => log(`грешка: ${String(error)}`),
                );
            };
            const stop = () => {
                running?.game.destroy();
                running?.host.dispose();
                running = null;
            };

            action('Нова игра', () => running?.game.commands.emit('restart'));
            void addPackActions();
            run(null);

            async function addPackActions(): Promise<void> {
                const index = await loadPackIndex().catch(() => null);
                for (const pack of index?.packs ?? []) {
                    const manifest = await loadPackManifest(pack).catch(() => null);
                    if (closed) return;
                    action(`🎨 ${manifest?.name ?? pack}`, () => run(pack));
                }
            }

            return {
                view,
                layout(width, height) {
                    size = { width, height };
                    running?.host.resize(width, height);
                },
                destroy() {
                    closed = true;
                    stop();
                },
            };
        },
    };
}

export const gameStories: Story[] = GAMES.map(gameStory);
