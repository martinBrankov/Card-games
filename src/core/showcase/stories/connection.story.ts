import { Container } from 'pixi.js';
import { ConnectionStatus } from '../../../components';
import { NETWORK } from '../../di/tokens';
import type { Story } from '../types';

const PING_MS = 3000;

/** ConnectionStatus is fed by core: network state → setState, measured ping → setRtt. */
export const connectionStory: Story = {
    id: 'connection',
    name: 'ConnectionStatus (WebSocket)',
    group: 'Мрежа',
    create({ injector, create, log, action }) {
        const network = injector.get(NETWORK);
        const view = new Container();
        const status = create(ConnectionStatus, { id: 'connection-status', kind: network.mock ? 'mock' : 'ws' });
        view.addChild(status);

        const ping = async (): Promise<number | null> => {
            if (!network.isOpen) return null;
            const t0 = performance.now();
            try {
                await network.request('ping', undefined, 5000);
                const rtt = Math.round(performance.now() - t0);
                status.commands.emit('setRtt', rtt);
                return rtt;
            } catch {
                status.commands.emit('setRtt', null);
                return null;
            }
        };
        status.commands.emit('setState', network.state);
        const stateSub = network.events.on('state').subscribe((s) => status.commands.emit('setState', s));
        status.output.on('tap').subscribe(() => void ping());
        const timer = setInterval(() => void ping(), PING_MS);
        void ping();

        action('Ping', async () => {
            const rtt = await ping();
            log(rtt === null ? 'ping: няма връзка' : `ping: ${rtt} ms`);
        });
        action('Echo', async () => {
            try {
                log(`echo ← ${JSON.stringify(await network.request('echo', { hello: 'world', at: Date.now() }))}`);
            } catch (err) {
                log(`echo ✗ ${(err as Error).message}`);
            }
        });
        if (network.mock) {
            const mock = network.mock;
            action('Прекъсни', () => mock.drop());
            action('Push', () => mock.push('game:event', { kind: 'demo', at: Date.now() }));
        }
        action('Disconnect', () => network.disconnect());
        action('Connect', () => network.connect().catch((err: Error) => log(`connect ✗ ${err.message}`)));

        return {
            view,
            layout: (w, h) => view.position.set(Math.round(w / 2), Math.round(h / 2)),
            destroy: () => {
                clearInterval(timer);
                stateSub.unsubscribe();
            },
        };
    },
};
