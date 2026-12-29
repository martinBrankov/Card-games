import { bramiProducts, defaultHouseAds, houseAds, httpsLink, type HouseAds, type Sponsor } from '../shared/houseAds';
import { sponsorBanner } from '../lobby/src/view/Sponsor';
import { button, el, field, form } from './ui';

function input(value: string, limit: number, url = false) {
    const node = el('input');
    node.type = url ? 'url' : 'text';
    node.maxLength = limit;
    node.required = true;
    node.value = value;
    node.oninput = () => node.setCustomValidity(!node.value && !node.required ? '' :
        url && !httpsLink(node.value) ? 'Въведи адрес с https:// без парола.' : node.value.trim() ? '' : 'Попълни полето.');
    return node;
}

export function renderCampaigns(list: HTMLElement, value: HouseAds | undefined, save: (next: HouseAds) => void) {
    const settings = houseAds(value);
    const { sites } = settings;
    const split = el('div', '', 'campaign stack');
    const ratio = el('input');
    ratio.type = 'range';
    ratio.min = '0';
    ratio.max = '100';
    ratio.value = String(settings.googlePercent);
    const caption = el('strong');
    const show = () => { caption.textContent = 'Google ' + ratio.value + '% · Собствени ' + (100 - ratio.valueAsNumber) + '%'; };
    ratio.oninput = show;
    ratio.onchange = () => save({ ...settings, googlePercent: ratio.valueAsNumber });
    show();
    split.append(caption, field('Дял на Google за рекламните блокове', ratio),
        el('small', 'Ако Google няма реклама, показваме активен сайт. Сайтовете се избират с равна вероятност. Плаващата лента е на Google и се изключва при 0% за Google.'));
    list.append(split);

    function edit(index: number) {
        const site = sites[index];
        const name = input(site?.name ?? '', 40);
        const url = input(site?.url ?? '', 1024, true);
        const title = input(site?.title ?? '', 64);
        const action = input(site?.action ?? 'Разгледай', 24);
        const image = input(site?.image ?? '', 1024, true);
        image.required = false;
        form(site ? 'Редактирай сайт' : 'Добави сайт', [
            field('Име на сайта', name), field('Адрес на сайта (https://)', url), field('Заглавие', title),
            field('Текст на бутона', action), field('Снимка за банера (https://, по избор)', image),
            el('small', 'Използвай кратко заглавие и квадратна продуктова снимка. Банерът се адаптира към телефона и компютъра.'),
        ], () => {
            const next: Sponsor = {
                name: name.value.trim(), url: url.value, title: title.value.trim(), action: action.value.trim(),
                enabled: site?.enabled ?? true,
            };
            if (image.value) next.image = image.value;
            if (site?.brami && next.url === defaultHouseAds().sites[0].url && !next.image) next.brami = true;
            sites[index] = next;
            save(settings);
        }, 'Приложи');
    }

    const bar = el('div', '', 'campaign between');
    bar.append(el('strong', 'Собствени сайтове'), button('+ Добави сайт', () => edit(sites.length), 'primary'));
    list.append(bar);
    if (!sites.some(s => s.enabled)) list.append(el('p', settings.googlePercent ?
        'Няма активен сайт. Само Google може да запълни местата.' : 'Няма активни реклами.', 'campaign'));
    sites.forEach((site, i) => {
        const card = el('div', '', 'campaign stack');
        const line = el('div', '', 'between');
        const tools = el('div', '', 'toolbar');
        tools.append(button(site.enabled ? 'Включен' : 'Спрян', () => {
            site.enabled = !site.enabled;
            save(settings);
        }, site.enabled ? 'switch on' : 'switch'), button('Редактирай', () => edit(i)), button('Премахни', () => {
            if (!confirm('Да премахна ли ' + site.name + ' от рекламите?')) return;
            sites.splice(i, 1);
            save(settings);
        }));
        line.append(el('strong', site.name), tools);
        const previews = el('div', '', 'toolbar');
        const count = site.brami && !site.image ? bramiProducts.length : 1;
        for (let n = 0; n < count; n++) previews.append(sponsorBanner(site, n, true));
        card.append(line, el('small', site.url), previews);
        if (site.image) card.append(el('small', 'Външната снимка се вижда в „Преглед“ на лобито.'));
        list.append(card);
    });
}
