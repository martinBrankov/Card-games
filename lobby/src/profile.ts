/** The player's profile page (`lobby/profile.html`), opened by „Профил“ in the lobby. Its parts: `view/profile/sections.ts`. */
import { gameInfo } from '@app/core/game/catalog';
import { SESSION_CHANNEL } from '../../shared/playerSession';
import { isOn, parseFlags } from '../../shared/flags';
import bundledFlags from '../../shared/flags.json';
import { liveSetting, playsOnline } from '../../shared/siteApi';
import { watchInvites } from '../../shared/social';
import { pictureUrl } from './model/banners';
import { account, authMode } from './model/auth';
import { h } from './view/dom';
import { ProfilePage } from './view/profile/ProfilePage';
import { SECTIONS } from './view/profile/sections';

const root = document.getElementById('profile');
if (!root) throw new Error('#profile missing in profile.html');

const lobby = new URL('./', location.href);
const version = new URLSearchParams(location.search).get('v');
if (version) lobby.searchParams.set('v', version);

/** A guest signs in at the lobby, which then comes back here. */
function signIn(): void {
    const target = new URL(lobby);
    target.searchParams.set('login', '1');
    try {
        sessionStorage.setItem('lobby.resume', location.href);
    } catch {
        // Without storage the player signs in and opens the profile again.
    }
    location.replace(target);
}

const liveFlags = liveSetting('flags');

async function start(container: HTMLElement): Promise<void> {
    let session;
    try {
        session = await account('session');
    } catch {
        const retry = h('button', { type: 'button', class: 'profile-button' }, 'Опитай пак');
        retry.onclick = () => void start(container);
        container.replaceChildren(h('main', { class: 'profile-offline' },
            h('p', { role: 'alert' }, 'Няма връзка с профила ти.'), retry, h('a', { href: lobby.href }, 'Към игрите')));
        return;
    }
    if (!session) return signIn();

    const name = session.name;
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel(SESSION_CHANNEL) : null;
    const online = authMode === 'supabase' && playsOnline();
    const flags = parseFlags((await liveFlags) ?? bundledFlags);
    const adsMode = new URLSearchParams(location.search).get('ads');
    let leaving = false;
    const page = new ProfilePage(container, {
        session,
        online,
        coins: isOn(flags, 'coins', name),
        ads: adsMode === 'off' || !isOn(flags, 'ads', name) ? null : adsMode === 'house' || navigator.webdriver ? 'house' : 'google',
        coin: pictureUrl(__BANNERS__.lobby, 'coin', 40, 40, devicePixelRatio),
        changed: () => channel?.postMessage('changed'),
        signedOut: () => {
            leaving = true;
            channel?.postMessage('changed');
            location.replace(lobby);
        },
    }, SECTIONS, { lobby: lobby.href, cover: pictureUrl(__BANNERS__['header-hall'], 'panorama', innerWidth, 260, devicePixelRatio) });
    if (online) watchInvites(false, id => gameInfo(id)?.name ?? id);

    /** Another tab signed out, changed the account or its password. */
    async function check() {
        if (leaving) return;
        const next = await account('session').catch(() => undefined);
        if (next === undefined || leaving) return;
        if (!next) {
            leaving = true;
            location.replace(lobby);
        } else if (next.name !== name) location.reload();
        else page.context.session = next;
    }
    if (channel) channel.onmessage = check;
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void check(); });
    window.addEventListener('pageshow', event => { if (event.persisted) void check(); });
}

void start(root);
