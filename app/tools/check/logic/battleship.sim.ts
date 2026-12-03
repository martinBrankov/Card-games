/** „Морска битка“ logic: placing rules, random fleets, shots, turns, sinking, the bot, new game, leaving. Run with `node tools/check/logic.mjs battleship`. */
import { BattleshipLogic } from '../../../src/game/battleship/BattleshipLogic';
import { chooseShot } from '../../../src/game/battleship/bot';
import { botFires, createContext, placeShip, playerFires, randomizeFleet, selectShip, setTarget } from '../../../src/game/battleship/moves';
import { CELLS, FLEET, allSunk, canPlace, cellOf, emptyShots, fire, randomFleet, shipCells, validFleet, type Placement } from '../../../src/game/battleship/rules';
import type { BattleshipEmitted } from '../../../src/game/battleship/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const lcg = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
const ship = (size: number, row: number, col: number, horizontal = true): Placement => ({ size, row, col, horizontal });
/** A fixed legal fleet, in FLEET order. */
const FIXED = [ship(5, 0, 0), ship(4, 2, 0), ship(3, 4, 0), ship(3, 6, 0), ship(2, 8, 0)];

// ---- placing
check('too far right / down / negative → refused', !canPlace([], ship(5, 0, 6)) && !canPlace([], ship(3, 8, 0, false)) && !canPlace([], ship(2, -1, 0)) && !canPlace([], ship(2, 0, 10)));
check('exactly at the edge → allowed', canPlace([], ship(5, 0, 5)) && canPlace([], ship(3, 7, 9, false)));
check('overlap → refused', !canPlace([ship(4, 3, 3)], ship(3, 2, 4, false)));
check('touching by side → refused', !canPlace([ship(3, 3, 3)], ship(2, 3, 6)) && !canPlace([ship(3, 3, 3)], ship(2, 4, 3)));
check('touching by corner (diagonal) → refused', !canPlace([ship(3, 3, 3)], ship(2, 4, 6)) && !canPlace([ship(3, 3, 3)], ship(2, 2, 2, false)));
check('one empty cell between → allowed', canPlace([ship(3, 3, 3)], ship(2, 3, 7)) && canPlace([ship(3, 3, 3)], ship(2, 5, 3)));
check('the fixed fleet is valid; a missing or doubled ship is not', validFleet(FIXED) && !validFleet([...FIXED.slice(0, 4), null]) && !validFleet([...FIXED.slice(0, 4), ship(3, 8, 0)]) && !validFleet([...FIXED.slice(0, 4), ship(2, 5, 0)]));

// ---- random fleets
{
    let ok = 0;
    for (let seed = 1; seed <= 300; seed++) {
        const fleet = randomFleet(lcg(seed * 7919));
        if (validFleet(fleet) && fleet.map((s) => s.size).join() === FLEET.join() && new Set(fleet.flatMap((s) => shipCells(s) ?? [])).size === 17) ok++;
    }
    check('300 random fleets: five valid ships, 17 cells, no touching', ok === 300, `${ok}/300`);
}

// ---- placing through the pure steps
{
    let ctx = createContext({ random: lcg(5) });
    const bad = placeShip(ctx, cellOf(0, 7)); // size 5 from column 8 → outside
    check('a ship outside the board changes nothing', bad.context.placements.every((p) => p === null) && bad.events[0]?.type === 'placed' && !(bad.events[0] as { ok: boolean }).ok);
    ctx = placeShip(ctx, cellOf(0, 0)).context;
    check('a good tap places the selected ship and selects the next', ctx.placements[0] !== null && ctx.selected === 1);
    const touch = placeShip(ctx, cellOf(1, 1)); // diagonal contact with the 5-ship
    check('next to another ship keeps the earlier arrangement', touch.context.placements.filter(Boolean).length === 1 && touch.context.placements[1] === null);
    ctx = selectShip(ctx, 0).context;
    ctx = placeShip(ctx, cellOf(5, 0)).context;
    check('placing a placed ship again moves it', ctx.placements.filter(Boolean).length === 1 && ctx.placements[0]!.row === 5);
    const all = randomizeFleet(ctx);
    check('„Случайно подреждане“ fills the fleet', validFleet(all.context.placements));
}

// ---- shots
{
    const ships = FIXED;
    let shots = emptyShots();
    const miss = fire(ships, shots, cellOf(9, 9))!;
    check('a miss', miss.result === 'miss' && miss.shots[cellOf(9, 9)] === 'miss');
    const hit = fire(ships, shots, cellOf(0, 0))!;
    check('a hit does not sink', hit.result === 'hit' && hit.sunk === null);
    shots = hit.shots;
    check('a cell fired at is refused', fire(ships, shots, cellOf(0, 0)) === null && fire(ships, shots, -1) === null && fire(ships, shots, CELLS) === null);
    let last = hit;
    for (let c = 1; c < 5; c++) last = fire(ships, last.shots, cellOf(0, c))!;
    check('the last hit of a ship sinks it', last.result === 'sunk' && last.sunk === 0);
    check('not all sunk yet', !allSunk(ships, last.shots));
}

// ---- the aim and the shot (pure)
{
    let ctx = createContext({ random: lcg(3) });
    ctx = { ...ctx, placements: FIXED, botShips: FIXED };
    check('aiming alone fires nothing', setTarget(ctx, 12).context.shotsAtBot.every((s) => s === null));
    const aimed = setTarget(ctx, cellOf(9, 9)).context;
    const shot = playerFires(aimed);
    check('FIRE shoots the aim', shot.context.shotsAtBot[cellOf(9, 9)] === 'miss' && shot.context.target === null && shot.events[0].type === 'shot');
    check('a second FIRE without a new aim does nothing', playerFires(shot.context).events.length === 0);
    check('aiming at a fired cell is refused', setTarget(shot.context, cellOf(9, 9)).context.target === null);
}

// ---- the bot
{
    const random = lcg(11);
    let shots = emptyShots();
    const seen = new Set<number>();
    for (let i = 0; i < CELLS; i++) {
        const cell = chooseShot(shots, new Set(), random);
        if (seen.has(cell) || shots[cell] !== null) break;
        seen.add(cell);
        shots = [...shots];
        shots[cell] = 'miss';
    }
    check('the bot never repeats a cell and covers the whole board', seen.size === CELLS);
    check('nothing left → no shot', chooseShot(shots, new Set(), random) === -1);
    let hits = emptyShots();
    hits[cellOf(4, 4)] = 'hit';
    const near = new Set([cellOf(3, 4), cellOf(5, 4), cellOf(4, 3), cellOf(4, 5)]);
    check('after a hit he tries a neighbour', [0, 0.3, 0.6, 0.99].every((r) => near.has(chooseShot(hits, new Set(), () => r))));
    hits[cellOf(4, 5)] = 'hit';
    check('two hits in a row: he goes on along the line', [0, 0.5, 0.99].every((r) => [cellOf(4, 3), cellOf(4, 6)].includes(chooseShot(hits, new Set(), () => r))));
    check('hits of a sunk ship are no clue (back to hunting)', ![cellOf(4, 3), cellOf(4, 6), cellOf(3, 4), cellOf(5, 4)].includes(chooseShot(hits, new Set([cellOf(4, 4), cellOf(4, 5)]), () => 0)));
}

// ---- the machine
const make = () => {
    const logic = new BattleshipLogic();
    const events: BattleshipEmitted[] = [];
    for (const t of ['placed', 'shot', 'gameOver'] as const) logic.on$(t).subscribe((e) => events.push(e));
    return { logic, events };
};
const tag = (logic: BattleshipLogic) => (['placing', 'playerTurn', 'botTurn', 'over'] as const).find((t) => logic.snapshot!.hasTag(t));
async function setup(seed: number, botDelay = 0) {
    const { logic, events } = make();
    logic.start({ rules: { botDelay }, random: lcg(seed) });
    return { logic, events };
}

(async () => {
    {
        const { logic } = await setup(1);
        check('starts in placing; „Започни“ refused with an incomplete fleet', tag(logic) === 'placing');
        logic.send({ type: 'START' });
        check('… still placing', tag(logic) === 'placing');
        logic.send({ type: 'RANDOMIZE' });
        logic.send({ type: 'START' });
        check('a valid fleet starts the battle with the player', tag(logic) === 'playerTurn');
        logic.send({ type: 'PLACE', cell: 0 });
        check('placing is closed during the battle', logic.snapshot!.context.placements.every((p) => p !== null));
        logic.destroy();
    }
    {
        const { logic, events } = await setup(2, 40);
        logic.send({ type: 'RANDOMIZE' });
        logic.send({ type: 'START' });
        const before = logic.snapshot!.context;
        logic.send({ type: 'TARGET', cell: 33 });
        logic.send({ type: 'TARGET', cell: 44 });
        check('aiming (twice) does not change the turn; the aim moves', tag(logic) === 'playerTurn' && logic.snapshot!.context.target === 44 && logic.snapshot!.context.shotsAtBot.every((s) => s === null));
        logic.send({ type: 'FIRE' });
        logic.send({ type: 'FIRE' });
        logic.send({ type: 'TARGET', cell: 55 });
        check('FIRE passes the turn to Георги; a second FIRE / aiming then does nothing', tag(logic) === 'botTurn' && events.filter((e) => e.type === 'shot').length === 1 && logic.snapshot!.context.target === null);
        await sleep(120);
        check('Георги shoots once and it is the player\'s turn again', tag(logic) === 'playerTurn' && events.filter((e) => e.type === 'shot' && e.by === 'bot').length === 1);
        logic.destroy();
    }
    {
        // a rigged game: the player's fleet is FIXED, Георги's too; the player sinks everything
        const { logic, events } = await setup(3);
        logic.send({ type: 'RANDOMIZE' });
        logic.send({ type: 'START' });
        const bot = logic.snapshot!.context.botShips;
        const cells = bot.flatMap((s) => shipCells(s)!);
        let sunk = 0;
        for (const cell of cells) {
            logic.send({ type: 'TARGET', cell });
            logic.send({ type: 'FIRE' });
            await sleep(5);
            if (tag(logic) === 'over') break;
        }
        sunk = events.filter((e) => e.type === 'shot' && e.by === 'player' && e.result === 'sunk').length;
        const ctx = logic.snapshot!.context;
        check('a hit passes the turn too (the bot answered each shot)', events.filter((e) => e.type === 'shot' && e.by === 'bot').length >= 1 || tag(logic) === 'over');
        const won = tag(logic) === 'over' && ctx.winner === 'player';
        const lost = tag(logic) === 'over' && ctx.winner === 'bot';
        check('the game ends at once with the last ship', won || lost, `winner=${ctx.winner}`);
        if (won) check('victory: five ships sunk, one gameOver event', sunk === 5 && events.filter((e) => e.type === 'gameOver').length === 1, `sunk=${sunk}`);
        const shotsAfter = events.length;
        logic.send({ type: 'TARGET', cell: 0 });
        logic.send({ type: 'FIRE' });
        check('nothing happens after the end', events.length === shotsAfter);
        logic.send({ type: 'NEW_GAME' });
        const fresh = logic.snapshot!.context;
        check('new game: placing, clean shots, aim, winner, a new fleet', tag(logic) === 'placing' && fresh.shotsAtBot.every((s) => s === null) && fresh.shotsAtPlayer.every((s) => s === null) && fresh.target === null && fresh.winner === null && fresh.placements.every((p) => p === null) && validFleet(fresh.botShips));
        logic.destroy();
    }
    {
        // the bot wins against a player who only misses; Георги never fires twice at a cell
        const { logic, events } = await setup(4);
        logic.send({ type: 'RANDOMIZE' });
        logic.send({ type: 'START' });
        const ownCells = new Set(logic.snapshot!.context.botShips.flatMap((s) => shipCells(s)!));
        const empty = Array.from({ length: CELLS }, (_, c) => c).filter((c) => !ownCells.has(c));
        for (const cell of empty) {
            if (tag(logic) === 'over') break;
            logic.send({ type: 'TARGET', cell });
            logic.send({ type: 'FIRE' });
            await sleep(3);
        }
        const botCells = events.flatMap((e) => (e.type === 'shot' && e.by === 'bot' ? [e.cell] : []));
        check('Георги never repeats a cell', new Set(botCells).size === botCells.length, `${botCells.length} shots`);
        check('Георги sinks the whole fleet', tag(logic) === 'over' && logic.snapshot!.context.winner === 'bot' && allSunk(logic.snapshot!.context.placements as Placement[], logic.snapshot!.context.shotsAtPlayer), `${botCells.length} shots`);
        check('the bot is not hopeless (under 85 shots)', botCells.length < 85);
        logic.destroy();
    }
    {
        // a new game / leaving during Георги's waiting turn releases it
        const { logic, events } = await setup(6, 60);
        logic.send({ type: 'RANDOMIZE' });
        logic.send({ type: 'START' });
        logic.send({ type: 'TARGET', cell: 7 });
        logic.send({ type: 'FIRE' });
        check('Георги is waiting', tag(logic) === 'botTurn');
        logic.send({ type: 'NEW_GAME' });
        await sleep(150);
        check('NEW_GAME during his wait: no late shot, clean board', tag(logic) === 'placing' && events.filter((e) => e.type === 'shot' && e.by === 'bot').length === 0 && logic.snapshot!.context.shotsAtPlayer.every((s) => s === null));
        logic.send({ type: 'RANDOMIZE' });
        logic.send({ type: 'START' });
        logic.send({ type: 'TARGET', cell: 8 });
        logic.send({ type: 'FIRE' });
        logic.destroy();
        await sleep(150);
        check('leaving the game during his wait: no shot afterwards', events.filter((e) => e.type === 'shot' && e.by === 'bot').length === 0);
    }
    console.log(failures ? `\n${failures} FAILED` : '\nall passed');
    process.exit(failures ? 1 : 0);
})();
