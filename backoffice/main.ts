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
import { supabaseAccessToken } from '../shared/supabaseAuth';
import { currentOperator, GLOBAL_VIEWS, icon, navButtons, OPERATOR_VIEWS, release, startPlatform, TITLES, type PlatformView } from './platform';
import { closeSite, GLOBAL, GLOBAL_SECTIONS, OPERATOR_SECTIONS, openSite, SITE_HEADINGS, SITE_ICONS, SITE_TITLES, type SiteSection } from './site';
import { el } from './ui';

const api = document.querySelector<HTMLMetaElement>('meta[name=platform]')?.content ?? '';
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const shell = get('shell');
const main = shell.querySelector('main')!;
const aside = shell.querySelector('aside')!;
const menu = get<HTMLButtonElement>('menu');
type Kind = 'global' | 'operator';

/** The gate also lets in an operator's own admin: our server knows who that is (GET /v1/me). */
async function admits(): Promise<boolean> {
    const token = await supabaseAccessToken();
    const res = await fetch(api + 'me', { headers: { authorization: 'Bearer ' + (token ?? '') } });
    return res.ok;
}
const admin = await requireAdmin('Бекофисът', api ? admits : undefined);

const siteButton = (section: SiteSection, kind: Kind) =>
    `<button type="button" data-site="${section}" data-scope="${kind}">${icon(SITE_ICONS[section])}${SITE_HEADINGS[section]}</button>`;
get('global-nav').innerHTML = navButtons(GLOBAL_VIEWS) + GLOBAL_SECTIONS.map(s => siteButton(s, 'global')).join('');
get('operator-nav').innerHTML = OPERATOR_SECTIONS.map(s => siteButton(s, 'operator')).join('') + navButtons(OPERATOR_VIEWS);

/** The small screen's menu (the side bar on a wide one). */
function openMenu(open: boolean) {
    aside.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
}
menu.onclick = () => openMenu(!aside.classList.contains('open'));

/** Marks the open section in the menu and the header. */
function mark(match: (btn: HTMLElement) => boolean, crumb: string) {
    for (const btn of shell.querySelectorAll<HTMLElement>('nav button')) btn.classList.toggle('sel', match(btn));
    get('crumb').textContent = crumb;
    openMenu(false);
    window.scrollTo(0, 0);
}

/** The settings section open now (to show it for another operator when the menu's operator changes). */
let open: { section: SiteSection; kind: Kind } | null = null;

const operatorName = () => get<HTMLSelectElement>('operator').selectedOptions[0]?.text ?? currentOperator();

function showSite(section: SiteSection, kind: Kind) {
    if (api && !release()) return;
    const target = !api ? 'site' : kind === 'global' ? GLOBAL : currentOperator();
    mark(btn => btn.dataset.site === section && btn.dataset.scope === kind,
        (kind === 'global' ? 'Глобални настройки' : api ? operatorName() : 'Сайт') + ' / ' + SITE_HEADINGS[section]);
    get('operator-box').hidden = !api;
    get('refresh').hidden = true;
    window.history.replaceState(null, '', api ? location.pathname + location.search : '#' + SITE_TITLES[section]);
    open = { section, kind };
    openSite(main, section, target);
}

/** A platform section without the platform (GitHub Pages): where it works. */
function showUnavailable(view: PlatformView) {
    closeSite();
    open = null;
    mark(btn => btn.dataset.go === view, 'Оператор / ' + TITLES[view]);
    window.history.replaceState(null, '', location.pathname + location.search);
    const head = el('div', '', 'between');
    head.append(el('h1', TITLES[view]), el('span', 'Само в платформата', 'tag warn'));
    const card = el('div', '', 'card stack unavailable');
    card.innerHTML = `<p>Глобалните настройки, операторите (игри и групи, ботове, играчи, уолет, транзакции, интеграции, тестова сесия) и записът на настройките работят през нашия сървър. Тук няма връзка с него.</p>
<p>Отвори бекофиса на <b>admin.gamuko.com</b>: там всички раздели работят, и от телефона.</p>
<p>На компютъра, без сървъра: <code>npm.cmd run demo --prefix server/platform</code> и административният ключ от <code>server/platform/.local/keys.json</code>.</p>
<div class="row"><a href="https://admin.gamuko.com/" target="_blank" rel="noopener noreferrer">admin.gamuko.com ↗</a><button type="button" data-site="lobby" data-scope="operator">Към лобито</button></div>`;
    main.replaceChildren(head, card);
}

/** The settings section named in the address (`#Флагове`), else the lobby (no platform). */
function sectionOfAddress(): SiteSection {
    let name = '';
    try { name = decodeURIComponent(location.hash.slice(1)); } catch { /* a broken address: the lobby */ }
    return OPERATOR_SECTIONS.find(s => SITE_TITLES[s] === name) ?? 'lobby';
}

shell.addEventListener('click', e => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (btn?.dataset.site) showSite(btn.dataset.site as SiteSection, btn.dataset.scope === 'global' ? 'global' : 'operator');
    else if (btn?.dataset.go && !api) showUnavailable(btn.dataset.go as PlatformView);
});

if (api) {
    // The platform: the account (or the admin key), then the global overview or the operator's own sections.
    startPlatform(api, {
        main,
        onOpen: () => {
            closeSite();
            open = null;
            openMenu(false);
            window.history.replaceState(null, '', location.pathname + location.search);
        },
        onAccess: access => {
            get('global-box').hidden = !access.global;
        },
        onOperator: (_operator, chosen) => {
            openMenu(false);
            // An operator's settings section open: the same one for the new operator. A global section (or the
            // overview's „Отвори“): the operator's own lobby. An operator's platform section: the platform keeps it.
            if (open?.kind === 'operator') showSite(open.section, 'operator');
            else if (open?.kind === 'global' || !chosen) showSite('lobby', 'operator');
            else return false;
            return true;
        },
    });
} else {
    get('mode').hidden = true;
    get('global-box').hidden = true;
    const exit = get<HTMLButtonElement>('exit');
    exit.hidden = !admin;
    if (admin) {
        exit.textContent = `Изход (${admin.name})`;
        exit.onclick = () => void adminSignOut();
    }
    get('operator-box').hidden = true;
    get('operator-label').textContent = 'Сайт';
    for (const btn of get('operator-nav').querySelectorAll<HTMLElement>('[data-go]')) btn.classList.add('locked');
    shell.hidden = false;
    showSite(sectionOfAddress(), 'operator');
}
