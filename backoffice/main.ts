/**
 * The backoffice of the platform: one shell (menu, header, main) with two kinds of sections.
 *
 * - Site (site.ts): the lobby (games, categories, recommended) and the feature flags. A draft saved through our
 *   server into the database; without the platform (GitHub Pages) they show the built settings only.
 * - Operators (platform.ts): operators, games and groups, bots, players, wallet, transactions, integrations,
 *   restrictions, test session. They need the platform: `<meta name="platform">` names its API ('/v1/': on
 *   admin.gamuko.com the Vercel build sets it and Vercel proxies it to our server; the platform's own server fills it
 *   when it serves this page). Elsewhere they say where to open them.
 *
 * The whole page is for admins only (shared/adminGate.ts): on every host but this computer a Supabase account that the
 * project's owner made an admin signs in first; the platform takes the same account (its token), and the local demo
 * asks for the platform's admin key.
 */
import { adminSignOut, requireAdmin } from '../shared/adminGate';
import { navButtons, release, startPlatform, TITLES, icon, type PlatformView } from './platform';
import { closeSite, openSite, SITE_HEADINGS, SITE_ICONS, SITE_TITLES, type SiteSection } from './site';
import { el } from './ui';

const api = document.querySelector<HTMLMetaElement>('meta[name=platform]')?.content ?? '';
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const shell = get('shell');
const main = shell.querySelector('main')!;
const aside = shell.querySelector('aside')!;
const menu = get<HTMLButtonElement>('menu');
const SECTIONS = Object.keys(SITE_TITLES) as SiteSection[];
const admin = await requireAdmin('Бекофисът');

get('site-nav').innerHTML = SECTIONS.map(s => `<button type="button" data-site="${s}">${icon(SITE_ICONS[s])}${SITE_HEADINGS[s]}</button>`).join('');
get('operator-nav').innerHTML = navButtons();

/** The small screen's menu (the side bar on a wide one). */
function openMenu(open: boolean) {
    aside.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
}
menu.onclick = () => openMenu(!aside.classList.contains('open'));

/** Marks the open section in the menu and the header. */
function mark(attribute: 'site' | 'go', value: string, crumb: string) {
    for (const btn of shell.querySelectorAll<HTMLElement>('nav button')) btn.classList.toggle('sel', btn.dataset[attribute] === value);
    get('crumb').textContent = crumb;
    openMenu(false);
    window.scrollTo(0, 0);
}

function showSite(section: SiteSection) {
    if (api && !release()) return;
    mark('site', section, 'Сайт / ' + SITE_HEADINGS[section]);
    get('operator-box').hidden = true;
    get('refresh').hidden = true;
    window.history.replaceState(null, '', '#' + SITE_TITLES[section]);
    openSite(main, section);
}

/** An operator section without the platform (GitHub Pages): where it works. */
function showUnavailable(view: PlatformView) {
    closeSite();
    mark('go', view, 'Оператори / ' + TITLES[view]);
    window.history.replaceState(null, '', location.pathname + location.search);
    const head = el('div', '', 'between');
    head.append(el('h1', TITLES[view]), el('span', 'Само в платформата', 'tag warn'));
    const card = el('div', '', 'card stack unavailable');
    card.innerHTML = `<p>Разделите на операторите (оператори, игри и групи, ботове, играчи, уолет, транзакции, интеграции, ограничения и тестова сесия) и записът на настройките работят през нашия сървър. Тук няма връзка с него.</p>
<p>Отвори бекофиса на <b>admin.gamuko.com</b>: там всички раздели работят, и от телефона.</p>
<p>На компютъра, без сървъра: <code>npm.cmd run demo --prefix server/platform</code> и административният ключ от <code>server/platform/.local/keys.json</code>.</p>
<div class="row"><a href="https://admin.gamuko.com/" target="_blank" rel="noopener noreferrer">admin.gamuko.com ↗</a><button type="button" data-site="lobby">Към лобито</button></div>`;
    main.replaceChildren(head, card);
}

/** The site section named in the address (`#Флагове`), else the lobby. */
function sectionOfAddress(): SiteSection {
    let name = '';
    try { name = decodeURIComponent(location.hash.slice(1)); } catch { /* a broken address: the lobby */ }
    return SECTIONS.find(s => SITE_TITLES[s] === name) ?? 'lobby';
}

shell.addEventListener('click', e => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (btn?.dataset.site) showSite(btn.dataset.site as SiteSection);
    else if (btn?.dataset.go && !api) showUnavailable(btn.dataset.go as PlatformView);
});

if (api) {
    // The platform: the admin key first (login form), then the operator overview; the site sections are in the same menu.
    startPlatform(api, {
        main,
        onOpen: () => {
            closeSite();
            openMenu(false);
            window.history.replaceState(null, '', location.pathname + location.search);
        },
    });
} else {
    get('mode').hidden = true;
    const exit = get<HTMLButtonElement>('exit');
    exit.hidden = !admin;
    if (admin) {
        exit.textContent = `Изход (${admin.name})`;
        exit.onclick = () => void adminSignOut();
    }
    get('operator-box').hidden = true;
    for (const btn of get('operator-nav').querySelectorAll('button')) btn.classList.add('locked');
    shell.hidden = false;
    showSite(sectionOfAddress());
}
