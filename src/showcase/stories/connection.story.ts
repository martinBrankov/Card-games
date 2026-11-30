import { Container } from 'pixi.js';
import { ConnectionBadge } from '../../components/ConnectionBadge';
import type { Story } from '../types';

export const connectionStory: Story = {
    id: 'connection',
    name: 'ConnectionBadge (WebSocket)',
    group: 'Мрежа',
    create({ core, log, action }) {
        const view = new Container();
        const badge = new ConnectionBadge({ core });
        view.addChild(badge);

        action('Ping', async () => {
            const rtt = await badge.ping();
            log(rtt === null ? 'ping: няма връзка' : `ping: ${rtt} ms`);
        });
        action('Echo', async () => {
            try {
                const res = await core.request('echo', { hello: 'world', at: Date.now() });
                log(`echo ← ${JSON.stringify(res)}`);
            } catch (err) {
                log(`echo ✗ ${(err as Error).message}`);
            }
        });
        if (core.mock) {
            const mock = core.mock;
            action('Прекъсни', () => {
                mock.drop();
                log('mock: връзката е прекъсната');
            });
            action('Push', () => {
                mock.push('game:event', { kind: 'demo', at: Date.now() });
            });
        }
        action('Disconnect', () => core.disconnect());
        action('Connect', () => {
            core.connect().catch((err: Error) => log(`connect ✗ ${err.message}`));
        });

        return {
            view,
            layout(w, h) {
                view.position.set(Math.round(w / 2), Math.round(h / 2));
            },
        };
    },
};
