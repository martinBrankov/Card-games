/**
 * The frame of the profile page: the way back to the games, the player (initial and name), a menu of the sections and
 * the sections themselves. It knows nothing about what a section holds: a new one is an entry in `sections.ts`.
 */
import type { Session } from '../../model/account';
import { h, initial } from '../dom';

/** What a section may use. */
export interface ProfileContext {
    /** The sign-in now (replaced when the password changes). */
    session: NonNullable<Session>;
    /** Friends and invitations work here (gamuko.com). */
    readonly online: boolean;
    /** The flag „Gamuko Coins“ is on for this player. */
    readonly coins: boolean;
    /** Where an ad for coins comes from: Google first, only our sponsors, or null = no ads. */
    readonly ads: 'google' | 'house' | null;
    /** The picture of a coin. */
    readonly coin: string | null;
    /** Tell the other tabs that the sign-in changed. */
    changed(): void;
    /** The player signed out: leave the page. */
    signedOut(): void;
}

export interface ProfileSection {
    /** Its place in the address (`profile.html#settings`). */
    id: string;
    title: string;
    /** Left out when false; default always there. */
    available?(context: ProfileContext): boolean;
    build(context: ProfileContext): HTMLElement;
}

export class ProfilePage {
    constructor(root: HTMLElement, readonly context: ProfileContext, all: readonly ProfileSection[],
        options: { lobby: string; cover: string | null }) {
        const { name } = context.session;
        const sections = all.filter(section => section.available?.(context) ?? true);
        root.replaceChildren(
            h('header', { class: 'profile-cover', style: options.cover ? `--cover: url("${options.cover}")` : null },
                h('a', { class: 'profile-back', href: options.lobby }, '‹ Към игрите')),
            h('main', { class: 'profile-page' },
                h('aside', { class: 'profile-side' },
                    h('div', { class: 'profile-player' }, initial(name),
                        h('div', {}, h('p', {}, 'Моят профил'), h('h1', {}, name))),
                    h('nav', { class: 'profile-menu', 'aria-label': 'Раздели на профила' },
                        ...sections.map(({ id, title }) => h('a', { href: '#' + id }, title)))),
                h('div', { class: 'profile-sections' }, ...sections.map(section =>
                    h('section', { class: 'profile-section', id: section.id, 'aria-labelledby': section.id + '-title' },
                        h('h2', { id: section.id + '-title' }, section.title), section.build(context))))),
            h('footer', { class: 'lobby-foot' }, h('a', { href: 'privacy.html' }, 'Поверителност и реклами')),
        );
        // the page is built after the browser looked for the address's section
        if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    }
}
