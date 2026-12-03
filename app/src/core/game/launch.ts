import { BattleshipGame, BelotGame, BlackjackGame, ChessGame, DamaGame, LudoGame, MahjongGame, MorrisGame, PokerGame, SantaseGame, TablaGame, ThreeFiveEightGame, WarGame, type Game } from '../../game';
import type { SignalBus } from '../../components';
import type { Injector } from '../di/Injector';
import { APP_BUS, SOUND } from '../di/tokens';
import type { Sound } from '../Sound';
import { RENAMED_PACKS } from './assetPacks';
import { ContainerGameHost } from './ContainerGameHost';
import { gameInfo, type GameId } from './catalog';

/** What core needs from any game: start it, restart it, destroy it. */
export type AnyGame = Game<object, { restart: void }, object>;

export interface LaunchedGame {
    host: ContainerGameHost;
    game: AnyGame;
    pack: string;
}

export interface LaunchOptions {
    /** Asset pack; default: the game's own. */
    pack?: string | null;
}

/** Builds a game with core's services: DI scope, asset packs, app bus, sounds. Call `game.start()` next. */
export function launchGame(id: GameId, injector: Injector, options: LaunchOptions = {}): LaunchedGame {
    const info = gameInfo(id);
    if (!info) throw new Error(`Няма игра „${id}“`);
    const asked = options.pack || info.defaultPack;
    const pack = RENAMED_PACKS[asked] ?? asked;
    const host = new ContainerGameHost(injector);
    const sound = injector.get(SOUND);
    const settings = { id, assetPack: pack };
    const game = createGame(id, settings, host, sound);
    if (injector.has(APP_BUS)) game.connect(injector.get(APP_BUS) as SignalBus);
    return { host, game, pack };
}

function createGame(id: GameId, settings: { id: string; assetPack: string }, host: ContainerGameHost, sound: Sound): AnyGame {
    switch (id) {
        case 'belot':
            return withBelotSounds(new BelotGame(settings, host), sound) as unknown as AnyGame;
        case 'santase':
            return withSantaseSounds(new SantaseGame(settings, host), sound) as unknown as AnyGame;
        case '358':
            return withThreeFiveEightSounds(new ThreeFiveEightGame(settings, host), sound) as unknown as AnyGame;
        case 'chess':
            return withChessSounds(new ChessGame(settings, host), sound) as unknown as AnyGame;
        case 'dama':
            return withDamaSounds(new DamaGame(settings, host), sound) as unknown as AnyGame;
        case 'morris':
            return withMorrisSounds(new MorrisGame(settings, host), sound) as unknown as AnyGame;
        case 'battleship':
            return withBattleshipSounds(new BattleshipGame(settings, host), sound) as unknown as AnyGame;
        case 'mahjong':
            return withMahjongSounds(new MahjongGame(settings, host), sound) as unknown as AnyGame;
        case 'ludo':
            return withLudoSounds(new LudoGame(settings, host), sound) as unknown as AnyGame;
        case 'tabla':
            return withTablaSounds(new TablaGame(settings, host), sound) as unknown as AnyGame;
        case 'blackjack':
            return withBlackjackSounds(new BlackjackGame(settings, host), sound) as unknown as AnyGame;
        case 'poker':
            return withPokerSounds(new PokerGame(settings, host), sound) as unknown as AnyGame;
        case 'war':
            return withWarSounds(new WarGame(settings, host), sound) as unknown as AnyGame;
    }
}

/** Games only announce what happened; core decides how it sounds. */
function withBelotSounds(game: BelotGame, sound: Sound): BelotGame {
    game.output.on('cardDealt').subscribe(() => sound.play('deal'));
    game.output.on('called').subscribe(() => sound.play('click'));
    game.output.on('cardPlayed').subscribe(() => sound.play('flip'));
    game.output.on('trickTaken').subscribe(() => sound.play('chip'));
    game.output.on('handEnd').subscribe(({ win }) => sound.play(win ? 'win' : 'lose'));
    return game;
}

function withSantaseSounds(game: SantaseGame, sound: Sound): SantaseGame {
    game.output.on('cardDealt').subscribe(() => sound.play('deal'));
    game.output.on('cardPlayed').subscribe(() => sound.play('flip'));
    game.output.on('trickTaken').subscribe(() => sound.play('chip'));
    game.output.on('marriage').subscribe(() => sound.play('notify'));
    game.output.on('handEnd').subscribe(({ win }) => sound.play(win ? 'win' : 'lose'));
    return game;
}

function withThreeFiveEightSounds(game: ThreeFiveEightGame, sound: Sound): ThreeFiveEightGame {
    game.output.on('cardDealt').subscribe(() => sound.play('deal'));
    game.output.on('cardPlayed').subscribe(() => sound.play('flip'));
    game.output.on('trickTaken').subscribe(() => sound.play('chip'));
    game.output.on('handEnd').subscribe(({ win }) => sound.play(win ? 'win' : 'lose'));
    game.output.on('matchEnd').subscribe(({ win }) => sound.play(win ? 'win' : 'lose'));
    return game;
}

function withChessSounds(game: ChessGame, sound: Sound): ChessGame {
    game.output.on('moved').subscribe(({ capture, check }) => sound.play(check ? 'notify' : capture ? 'chip' : 'flip'));
    game.output.on('gameOver').subscribe(({ win, draw }) => sound.play(win ? 'win' : draw ? 'notify' : 'lose'));
    return game;
}

function withDamaSounds(game: DamaGame, sound: Sound): DamaGame {
    game.output.on('moved').subscribe(({ capture, crowned }) => sound.play(crowned ? 'notify' : capture ? 'chip' : 'flip'));
    game.output.on('gameOver').subscribe(({ win, draw }) => sound.play(win ? 'win' : draw ? 'notify' : 'lose'));
    return game;
}

function withMorrisSounds(game: MorrisGame, sound: Sound): MorrisGame {
    game.output.on('moved').subscribe(({ mill }) => sound.play(mill ? 'notify' : 'flip'));
    game.output.on('removed').subscribe(() => sound.play('chip'));
    game.output.on('gameOver').subscribe(({ win, draw }) => sound.play(win ? 'win' : draw ? 'notify' : 'lose'));
    return game;
}

function withBattleshipSounds(game: BattleshipGame, sound: Sound): BattleshipGame {
    game.output.on('placed').subscribe(({ ok }) => sound.play(ok ? 'flip' : 'error'));
    game.output.on('shot').subscribe(({ result }) => sound.play(result === 'miss' ? 'flip' : result === 'hit' ? 'chip' : 'notify'));
    game.output.on('gameOver').subscribe(({ win }) => sound.play(win ? 'win' : 'lose'));
    return game;
}

function withMahjongSounds(game: MahjongGame, sound: Sound): MahjongGame {
    game.output.on('selected').subscribe(() => sound.play('click'));
    game.output.on('matched').subscribe(() => sound.play('chip'));
    game.output.on('blocked').subscribe(() => sound.play('error'));
    game.output.on('shuffled').subscribe(() => sound.play('deal'));
    game.output.on('won').subscribe(() => sound.play('win'));
    return game;
}

function withLudoSounds(game: LudoGame, sound: Sound): LudoGame {
    game.output.on('rolled').subscribe(() => sound.play('deal'));
    game.output.on('moved').subscribe(({ knocked }) => sound.play(knocked ? 'lose' : 'flip'));
    game.output.on('gameOver').subscribe(({ win }) => sound.play(win ? 'win' : 'lose'));
    return game;
}

function withTablaSounds(game: TablaGame, sound: Sound): TablaGame {
    game.output.on('rolled').subscribe(() => sound.play('deal'));
    game.output.on('moved').subscribe(({ hit }) => sound.play(hit ? 'chip' : 'flip'));
    game.output.on('gameOver').subscribe(({ win }) => sound.play(win ? 'win' : 'lose'));
    return game;
}

function withBlackjackSounds(game: BlackjackGame, sound: Sound): BlackjackGame {
    game.output.on('cardDealt').subscribe(() => sound.play('deal'));
    game.output.on('cardRevealed').subscribe(() => sound.play('flip'));
    game.output.on('betPlaced').subscribe(() => sound.play('chip'));
    game.output.on('roundEnd').subscribe(({ win, payout, bet }) => sound.play(win ? 'win' : payout === bet ? 'notify' : 'lose'));
    game.output.on('gameOver').subscribe(() => sound.play('lose'));
    return game;
}

function withPokerSounds(game: PokerGame, sound: Sound): PokerGame {
    game.output.on('handStarted').subscribe(() => sound.play('deal'));
    game.output.on('chipsBet').subscribe(() => sound.play('chip'));
    game.output.on('handEnd').subscribe(({ win }) => sound.play(win ? 'win' : 'lose'));
    game.output.on('gameOver').subscribe(({ win }) => sound.play(win ? 'win' : 'lose'));
    return game;
}

function withWarSounds(game: WarGame, sound: Sound): WarGame {
    game.output.on('dealt').subscribe(() => sound.play('deal'));
    game.output.on('revealed').subscribe(() => sound.play('flip'));
    game.output.on('tie').subscribe(() => sound.play('click'));
    game.output.on('collected').subscribe(() => sound.play('chip'));
    game.output.on('gameOver').subscribe(({ winner }) => sound.play(winner === 'you' ? 'win' : 'lose'));
    return game;
}
