/**
 * Where an online game may run: our server starts as many instances of the game servers as are needed, on one or more
 * machines (server/dispatcher/fleet.mjs), and a ticket opens one of them. `https://api.gamuko.com/s92/games/chess` is a slot
 * of the main machine, `https://fsn1-a1b2.rt.gamuko.com/s92/games/chess` of another one.
 */
const INSTANCE = /^(?:wss|https):\/\/(?:api|[a-z0-9-]+\.rt)\.gamuko\.com\/(?:s\d\d\/)?games\/([\w-]+)(\/enter)?$/;

/** `url` (without its query and hash) is the address of `game` on a server of ours; `enter`: the page that takes a ticket. */
export function isGameServer(url: string, game?: string, enter = false): boolean {
    const found = INSTANCE.exec(url.split(/[?#]/)[0]);
    return !!found && (!game || found[1] === game) && !!found[2] === enter;
}
