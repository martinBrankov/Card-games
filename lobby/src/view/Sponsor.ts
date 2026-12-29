import type { Sponsor } from '../../../shared/houseAds';
import { h } from './dom';

export const bramiProducts = [
    { name: 'Крем за лице', detail: 'с шафран', photo: __BANNERS__.brami.square, slug: 'krem-za-litse-s-shafran' },
    { name: 'Шампоан', detail: 'с шафран', photo: __BANNERS__.brami.wide, slug: 'shampoan-s-shafran' },
    { name: 'Лосион за тяло', detail: 'с шафран', photo: __BANNERS__['brami-lotion'].wide, slug: 'krem-losion-za-tyalo-s-shafran' },
    { name: 'Душ гел', detail: 'за мъже', photo: __BANNERS__['brami-shower'].wide, slug: 'dush-gel-za-kosa-i-tyalo-za-mazhe' },
];

export function sponsorBanner(site: Sponsor, index: number, preview = false) {
    const product = site.brami && !site.image ? bramiProducts[index] : undefined;
    const prefix = preview ? '../' : './';
    const brand = h('strong', { class: 'promo-brand' }, site.name);
    const photo = product ? prefix + product.photo : (!preview && site.image);
    const custom = site.title !== 'Козметика с шафран';
    const title = product && !custom ? product.name + ' ' + product.detail : site.title;
    const headline = product && !custom ? [product.name + ' ', h('em', {}, product.detail)] : [title];
    const href = product && site.url === 'https://www.brami.shop/' ? site.url + 'produkti/' + product.slug : site.url;
    const action = product && site.action === 'Виж продуктите' ? 'Виж продукта' : site.action;
    const link = h('a', {
        class: 'promo-link', 'data-brami': product?.slug, href, rel: 'sponsored noopener noreferrer', target: '_blank',
        'aria-label': 'Реклама · ' + site.name + ' · ' + title + ' · ' + action,
    }, h('span', { class: 'promo-badge' }, 'Реклама'), brand,
    h('span', { class: 'promo-title' }, ...headline), h('span', { class: 'promo-action' }, action + ' →'));
    if (photo) {
        const img = h('img', { class: 'promo-photo', src: photo, alt: '', referrerpolicy: 'no-referrer' });
        img.onerror = () => img.remove();
        if (product) link.append(h('img', { class: 'promo-wall', src: photo, alt: '' }));
        link.append(img);
    }
    return h('div', { class: 'promo-banner' }, link);
}
