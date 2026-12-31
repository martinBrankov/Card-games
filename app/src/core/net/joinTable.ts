import type { ContainerGameHost } from '../game/ContainerGameHost';
import { OnlineTable } from './OnlineTable';

/** Sits the player at a table of `server` (`game/online/TableServer`); resolves when the game can begin. */
export async function joinTable(host: ContainerGameHost, server: string, seats: number): Promise<OnlineTable> {
    const choice = new URL(location.href);
    choice.searchParams.delete('server');
    const table = new OnlineTable(host.network({ url: server }), { again: () => location.reload(), leave: () => location.assign(choice), lobby: () => document.getElementById('back')?.click() }, seats);
    await table.joined;
    return table;
}
