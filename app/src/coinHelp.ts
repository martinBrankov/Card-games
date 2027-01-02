import type { Help, HelpGate } from './core/App';
import type { Features } from '../../shared/flags';
import { Coins, CoinsError } from '../../shared/coins';
import { prepareReward } from '../../shared/rewardAds';
import { setupPopup } from '../../shared/social';
import { lobbyUrl, signIn, type Player } from './playerAccess';

/** The kinds of games whose „Подсказка“ and „Върни“ may cost coins: the player is alone there (Martin, 2.1.2027). */
const KINDS = new Set(['puzzles', 'solitaire']);
/** Their „Върни“ takes back a part while building: it belongs to the game. */
const NOT_HERE = new Set(['rails']);
/** So many a day are free, in all games together. */
const FREE: Record<Help, number> = { HINT: 5, UNDO: 30 };
const ITEM: Record<Help, string> = { HINT: 'hint', UNDO: 'undo' };
const TITLE: Record<Help, string> = { HINT: 'Подсказка', UNDO: 'Връщане на ход' };
const USED = 'gamuko.help';

const today = () => new Date().toLocaleDateString('en-CA');
/** Counts one free use; false = today's are over. */
function takeFree(help: Help): boolean {
    try {
        const saved = JSON.parse(localStorage.getItem(USED) ?? 'null');
        const used = saved?.day === today() ? saved : { day: today() };
        if ((used[help] ?? 0) >= FREE[help]) return false;
        localStorage.setItem(USED, JSON.stringify({ ...used, [help]: (used[help] ?? 0) + 1 }));
        return true;
    } catch {
        return true; // nowhere to count
    }
}

const coinsText = (n: number) => n + (n === 1 ? ' монета' : ' монети');

/**
 * What „Подсказка“ and „Върни“ cost in this game; undefined = nothing. Free ones first, then coins: the player is asked
 * once per page for each, later presses are paid at once. Without an answer of the service they are free.
 */
export function coinHelp(game: string, categoryOf: Record<string, string> | undefined, player: Player | null, features: Features, onCover: (on: boolean) => void): HelpGate | undefined {
    if (!features.coins || NOT_HERE.has(game) || !KINDS.has(categoryOf?.[game] ?? '')) return undefined;
    const member = player?.auth === 'supabase' ? player : null;
    const coins = member && new Coins(member.name);
    const agreed = new Set<Help>();
    let busy = false;

    function guest(help: Help) {
        const { dialog, content, button } = setupPopup(TITLE[help], 'GAMUKO COINS');
        const text = document.createElement('p');
        text.textContent = 'Безплатните за днес свършиха. С профил печелиш монети и ги ползваш за още.';
        content.append(text, button('Вход или регистрация', () => void signIn(), true), button('Назад', () => dialog.close()));
    }

    async function buy(help: Help, go: () => void): Promise<boolean> {
        try {
            await coins!.buy(ITEM[help]);
        } catch (error) {
            if ((error as CoinsError).status === 402) return false;
            // the service is away: the player does not wait for it
            if (error instanceof CoinsError && error.status !== 401) return go(), true;
            throw error;
        }
        agreed.add(help);
        go();
        return true;
    }

    async function offer(help: Help, go: () => void) {
        try {
            await coins!.load();
        } catch (error) {
            return (error as CoinsError).status === 401 ? guest(help) : go();
        }
        const { dialog, content, button } = setupPopup(TITLE[help], 'GAMUKO COINS');
        const text = document.createElement('p');
        const price = coins!.state!.offers[ITEM[help]].price;
        const take = button('Вземи за ' + coinsText(price), async () => {
            if (!(await buy(help, () => { dialog.close(); go(); }))) throw new CoinsError(402);
        }, true);
        let show: (() => Promise<boolean>) | null = null;
        const watch = button('', async () => {
            if (!show) return;
            const ad = show;
            show = null;
            try {
                await coins!.watch(ad);
            } finally {
                void ready();
            }
        });
        const tell = () => {
            const { balance, ad } = coins!.state!;
            text.textContent = `Безплатните за днес свършиха. Имаш ${coinsText(balance)}. Следващите в тази игра се плащат, без да питаме пак.`;
            take.hidden = balance < price;
            watch.hidden = !features.ads || !ad.left;
            watch.textContent = show ? 'Гледай реклама · +' + coinsText(ad.coins) : 'Търсим реклама…';
            watch.disabled = !show;
        };
        async function ready() {
            tell();
            if (watch.hidden) return;
            show = await prepareReward({ lobby: lobbyUrl(), google: !navigator.webdriver && new URLSearchParams(location.search).get('ads') !== 'house', onCover });
            tell();
            if (!show) watch.textContent = 'Сега няма реклама';
        }
        content.append(text, take, watch, button('Назад', () => dialog.close()));
        await ready();
    }

    return (help, go) => {
        if (takeFree(help)) return true;
        if (!coins) {
            guest(help);
            return false;
        }
        if (busy) return false;
        busy = true;
        const work = agreed.has(help) ? buy(help, go).then((done) => (done ? undefined : offer(help, go))) : offer(help, go);
        void work.catch(() => guest(help)).finally(() => { busy = false; });
        return false;
    };
}
