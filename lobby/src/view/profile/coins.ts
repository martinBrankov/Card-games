/** „Gamuko Coins“ on the profile page: the balance, an ad for coins, days without ads and the player's skin. */
import { SKINS, type Skin } from '../../../../shared/flags';
import { Coins, CoinsError, type CoinsState } from '../../../../shared/coins';
import { prepareReward } from '../../../../shared/rewardAds';
import { workButton } from '../../../../shared/social';
import { h } from '../dom';
import type { ProfileSection } from './ProfilePage';

const DAYS: Record<number, string> = { 1: '1 ден', 7: '7 дни', 30: '30 дни' };
const LOOK: Record<Skin, string> = { emerald: 'Черно и златно', glass: 'Прозрачни бутони и табели', classic: 'Златният вид отпреди' };
const date = (ms: number) => new Date(ms).toLocaleString('bg-BG', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const coinsText = (n: number) => n + (n === 1 ? ' монета' : ' монети');

export const coinIcon = (src: string | null) => (src ? h('img', { class: 'coin', src, alt: '', draggable: 'false' }) : null);

export const coins: ProfileSection = {
    id: 'coins',
    title: 'Gamuko Coins',
    available: ({ online, coins: on }) => online && on,
    build({ session, ads, coin }) {
        const wallet = new Coins(session.name);
        const note = h('p', { class: 'profile-status', role: 'status' });
        const button = (text: string, work: () => unknown, gold = false) => {
            const element = workButton(note)(text, work);
            element.className = 'profile-button' + (gold ? ' is-gold' : '');
            return element;
        };
        const row = (title: string, text: string, ...end: (HTMLElement | null)[]) =>
            h('div', { class: 'profile-row' }, h('span', {}, h('strong', {}, title), h('small', {}, text)), h('span', { class: 'coin-actions' }, ...end));
        const list = h('div', {});
        let show: (() => Promise<boolean>) | null | undefined;

        const act = (work: () => Promise<CoinsState>, done: string) => async () => {
            await work();
            draw();
            note.textContent = done;
        };
        /** A purchase asks once: the first press shows what it costs, the second pays. */
        function price(item: string, done: string): HTMLElement {
            const cost = wallet.state!.offers[item].price;
            const element = button(String(cost), async () => {
                if (wallet.state!.balance < cost) throw new CoinsError(402);
                if (!element.classList.contains('is-gold')) {
                    element.classList.add('is-gold');
                    element.lastChild!.textContent = 'Вземи за ' + cost;
                    return;
                }
                await act(() => wallet.buy(item), done)();
            });
            element.setAttribute('aria-label', 'Вземи за ' + coinsText(cost));
            element.prepend(...[coinIcon(coin)].filter((icon) => !!icon));
            return element;
        }
        const watch = button('', async () => {
            const ad = show;
            if (!ad) return;
            show = undefined;
            try {
                await act(() => wallet.watch(ad), 'Получи ' + coinsText(wallet.state!.ad.coins) + '.')();
            } finally {
                void ready();
            }
        }, true);

        function draw() {
            const { balance, adsUntil, owned, skin, ad, offers, now } = wallet.state!;
            watch.textContent = show ? '+' + ad.coins : !ad.left ? 'Утре пак' : show === null ? 'Сега няма' : 'Търсим…';
            watch.disabled = !show || !ad.left;
            const worn = skin ?? 'emerald';
            list.replaceChildren(
                h('p', { class: 'coin-balance' }, coinIcon(coin), h('b', {}, String(balance)), balance === 1 ? ' монета' : ' монети'),
                ...(ads ? [row('Гледай реклама', ad.left ? `+${coinsText(ad.coins)} за изгледана реклама. Днес още ${ad.left}.` : 'Изгледа всички за днес.', watch)] : []),
                h('h3', {}, 'Игра без реклами'),
                ...(adsUntil > now ? [h('p', { class: 'coin-until' }, 'Нямаш реклами до ' + date(adsUntil) + '.')] : []),
                ...Object.entries(offers).filter(([, offer]) => offer.days).map(([id, offer]) =>
                    row(DAYS[offer.days!] ?? offer.days + ' дни', adsUntil > now ? 'Добавя се към оставащото време.' : 'В лобито и във всички игри.', price(id, 'Готово. Играеш без реклами.'))),
                h('h3', {}, 'Визия на игрите'),
                ...(Object.keys(SKINS) as Skin[]).map((id) => {
                    const item = Object.keys(offers).find((key) => offers[key].skin === id);
                    const mine = !item || owned.includes(id);
                    return row(SKINS[id], LOOK[id], h('a', { class: 'profile-button', href: '../play.html?game=belot&skin=' + id }, 'Виж'),
                        worn === id ? h('span', { class: 'coin-worn' }, 'Избрана') : mine ? button('Избери', act(() => wallet.wear(id), 'Визията е сменена.')) : price(item, 'Визията е твоя и е избрана.'));
                }),
                h('h3', {}, 'Подсказки и връщане на ход'),
                h('p', { class: 'coin-until' }, `В пъзелите и пасиансите имаш безплатни всеки ден. След тях подсказката е ${coinsText(offers.hint.price)}, а върнатият ход ${coinsText(offers.undo.price)}.`),
                h('p', { class: 'coin-until' }, 'Монетите не се обменят за пари и не се залагат в игрите.'));
        }
        async function ready() {
            if (!ads || !wallet.state!.ad.left) return draw();
            draw();
            show = await prepareReward({ lobby: new URL('./', location.href), google: ads === 'google' });
            draw();
        }
        const load = async () => {
            note.textContent = '';
            try {
                await wallet.load();
                await ready();
            } catch (error) {
                note.replaceChildren((error as Error).message, ' ', button('Опитай пак', load));
            }
        };
        void load();
        return h('div', { class: 'profile-coins' }, list, note);
    },
};
