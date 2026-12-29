import { bramiProducts, sponsorText, type Sponsor } from '../../../shared/houseAds';
import { h } from './dom';

export function sponsorBanner(site: Sponsor, index: number, preview = false) {
    const product = site.brami && !site.image ? bramiProducts[index] : undefined;
    const prefix = preview ? '../' : './';
    const brand = h('strong', { class: 'promo-brand' }, site.name);
    const photo = product ? prefix + __BANNERS__[product.banner][product.shape] : (!preview && site.image);
    const { title, href, action, product: named } = sponsorText(site, product);
    const headline = named ? [named.name + ' ', h('em', {}, named.detail)] : [title];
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
