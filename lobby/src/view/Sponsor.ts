import type { Sponsor } from '../../../shared/houseAds';
import { h } from './dom';

/** The same campaign adapts to a leaderboard, a phone strip and a medium rectangle. */
export function sponsorBanner(site: Sponsor, face: boolean, preview = false) {
    const art = __BANNERS__.brami;
    const prefix = preview ? '../' : './';
    const brand = site.brami && site.image && art?.logo
        ? h('img', { class: 'promo-logo', src: prefix + art.logo, alt: site.name })
        : h('strong', { class: 'promo-brand' }, site.name);
    const photo = (!preview && site.image) || (site.brami && art ? prefix + (face ? art.square : art.wide) : '');
    const title = face && site.brami && site.title === 'Козметика с шафран' ? 'Крем за лице с шафран' : site.title;
    const campaign = site.brami && !site.image;
    const headline = campaign && site.title === 'Козметика с шафран'
        ? [face ? 'Крем за лице ' : 'Козметика ', h('em', {}, 'с шафран')]
        : [title];
    const link = h('a', {
        class: 'promo-link', 'data-brami': campaign ? (face ? 'ivory' : 'lilac') : null, href: site.url, rel: 'sponsored noopener noreferrer', target: '_blank',
        'aria-label': 'Реклама · ' + site.name + ' · ' + title + ' · ' + site.action,
    }, h('span', { class: 'promo-badge' }, 'Реклама'), brand,
    h('span', { class: 'promo-title' }, ...headline), h('span', { class: 'promo-action' }, site.action + ' →'));
    if (photo) {
        const img = h('img', { class: 'promo-photo', src: photo, alt: '', referrerpolicy: 'no-referrer' });
        img.onerror = () => img.remove();
        if (campaign) link.append(h('img', { class: 'promo-wall', src: photo, alt: '' }));
        link.append(img);
    }
    return h('div', { class: 'promo-banner' }, link);
}
