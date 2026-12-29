/**
 * Writes the static pages of the site into a built app folder (Node only, no dependencies):
 *
 *   node site/build.mjs [app/dist]
 *
 *   igri/index.html              all games by kind            igri/<kind slug>/index.html   the games of a kind
 *   igri/<slug>/index.html       description, rules and a tip  za-nas/index.html             about + questions
 *   kontakti/index.html          contact address
 *   igri/site.css, robots.txt, sitemap.xml
 *
 * No scripts: search engines and AdSense read them as they are. Links are relative (they work on gamuko.com and under
 * /Card-games/); `canonical` always names gamuko.com. Pictures are the lobby's (lobby/banners, copied by lobby/build.mjs).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSite, ROOT, SITE } from './model.mjs';

const BANNERS = join(ROOT, 'lobby/banners');

/** [width, height] from the header of a WebP file, so the page keeps the right place while a picture loads. */
function webpSize(file) {
    const b = readFileSync(file);
    const type = b.toString('latin1', 12, 16);
    if (type === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
    if (type === 'VP8L') return [(b.readUInt32LE(21) & 0x3fff) + 1, ((b.readUInt32LE(21) >>> 14) & 0x3fff) + 1];
    return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const paragraphs = (list) => list.filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join('\n');
/** JSON for a <script>: `<` is escaped so no text can close it. */
const ld = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

/** The first of `kinds` the game has: { file (under banners/), width, height }; the half-size copy when `small`. */
function picture(id, kinds, small) {
    for (const kind of kinds) {
        const name = `${id}-${kind}.webp`;
        if (!existsSync(join(BANNERS, name))) continue;
        const half = small && existsSync(join(BANNERS, 'small', name));
        const file = `${half ? 'small/' : ''}${name}`;
        const [width, height] = webpSize(join(BANNERS, file));
        return { file, width, height };
    }
    return null;
}

/** Every page as { path, html }; `path` ends with „/“. */
export function pages(model = readSite(), adsense = adsenseTag(), version = 'local') {
    const { site, kinds, games } = model;
    const gamePath = (g) => `igri/${g.slug}/`;
    const kindPath = (k) => `igri/${k.slug}/`;

    const layout = ({ path, title, description, image, crumbs, data = [], body }) => {
        const up = '../'.repeat(path.split('/').length - 1);
        const url = `${site.origin}/${path}`;
        const trail = [['Игри', 'igri/'], ...crumbs];
        const breadcrumbs = {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: trail.map(([name, to], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${site.origin}/${to}` })),
        };
        const html = `<!doctype html>
<html lang="bg">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#070709">
    ${adsense}
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}">
    <link rel="canonical" href="${url}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="${esc(site.brand)}">
    <meta property="og:locale" content="bg_BG">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(description)}">
    <meta property="og:url" content="${url}">
    ${image ? `<meta property="og:image" content="${site.origin}/lobby/banners/${image.file}">
    <meta name="twitter:card" content="summary_large_image">` : ''}
    <link rel="icon" href="data:,">
    <link rel="stylesheet" href="${up}igri/site.css?v=${version}">
    ${[...(trail.length > 1 ? [breadcrumbs] : []), ...data].map(ld).join('\n    ')}
</head>
<body>
<header class="site-head wrap">
    <a class="brand" href="${up}lobby/">${esc(site.brand)}</a>
    <nav aria-label="Основно меню"><a href="${up}igri/">Всички игри</a><a href="${up}za-nas/">За нас</a><a href="${up}kontakti/">Контакти</a></nav>
</header>
<main class="wrap">
${trail.length > 1 ? `<nav class="crumbs" aria-label="Къде си">${trail.map(([name, to], i) => (i === trail.length - 1 ? `<span aria-current="page">${esc(name)}</span>` : `<a href="${up}${to}">${esc(name)}</a>`)).join(' › ')}</nav>` : ''}
${body(up)}
</main>
<footer class="site-foot"><div class="wrap">
    <a href="${up}lobby/">Към игрите</a>${kinds.map((k) => `<a href="${up}${kindPath(k)}">${esc(k.h1)}</a>`).join('')}<a href="${up}za-nas/">За нас</a><a href="${up}kontakti/">Контакти</a><a href="${up}lobby/privacy.html">Поверителност и реклами</a>
</div></footer>
</body>
</html>
`;
        return { path, html };
    };

    const cards = (list, up, heading) =>
        `<ul class="games">${list
            .map((g) => {
                const image = picture(g.id, ['square'], true);
                const img = image
                    ? `<img src="${up}lobby/banners/${image.file}" width="${image.width}" height="${image.height}" alt="" loading="lazy">`
                    : '<span class="no-picture"></span>';
                return `<li><a href="${up}${gamePath(g)}">${img}<${heading}>${esc(g.name)}</${heading}><p>${esc(g.tagline)}</p></a></li>`;
            })
            .join('\n')}</ul>`;

    const kindLinks = (up) => `<ul class="kinds">${kinds.map((k) => `<li><a href="${up}${kindPath(k)}">${esc(k.h1)}</a></li>`).join('')}</ul>`;

    const all = layout({
        path: 'igri/',
        ...site.all,
        crumbs: [],
        body: (up) => `<h1>${esc(site.all.h1)}</h1>
<div class="prose">${paragraphs(site.all.intro)}</div>
${kindLinks(up)}
${kinds.map((k) => `<h2>${esc(k.h1)}</h2>\n${cards(k.games, up, 'h3')}`).join('\n')}`,
    });

    const about = layout({
        path: 'za-nas/',
        ...site.about,
        crumbs: [['За нас', 'za-nas/']],
        body: (up) => `<h1>${esc(site.about.h1)}</h1>
<div class="prose">${paragraphs(site.about.intro)}</div>
${kindLinks(up)}
<h2>Често задавани въпроси</h2>
<div class="prose">${site.faq.map(([q, a]) => `<h3>${esc(q)}</h3>\n<p>${esc(a)}</p>`).join('\n')}</div>`,
    });

    const contact = layout({
        path: 'kontakti/',
        ...site.contact,
        crumbs: [['Контакти', 'kontakti/']],
        body: (up) => `<h1>${esc(site.contact.h1)}</h1>
<div class="prose">${paragraphs(site.contact.intro)}</div>
<p><a class="play" href="mailto:${esc(site.email)}">${esc(site.email)}</a></p>
${site.contact.topics.map(([h, p]) => `<h2>${esc(h)}</h2>\n<div class="prose">${paragraphs([p])}</div>`).join('\n')}
<p class="prose">Виж и <a href="${up}za-nas/">често задаваните въпроси</a> и <a href="${up}lobby/privacy.html">как пазим данните</a>.</p>`,
    });

    const kindPages = kinds.map((k) =>
        layout({
            path: kindPath(k),
            title: k.title,
            description: k.description,
            image: picture(k.games[0].id, ['wide', 'panorama'], false),
            crumbs: [[k.h1, kindPath(k)]],
            body: (up) => `<h1>${esc(k.h1)}</h1>
<div class="prose">${paragraphs(k.intro)}</div>
<h2>Избери игра</h2>
${cards(k.games, up, 'h3')}`,
        }),
    );

    const gamePages = games.map((g) => {
        const image = picture(g.id, ['wide', 'panorama', 'square'], false);
        const shown = picture(g.id, ['wide', 'panorama', 'square'], true);
        const url = `${site.origin}/${gamePath(g)}`;
        return layout({
            path: gamePath(g),
            title: g.title,
            description: g.description,
            image,
            crumbs: [[g.kind.h1, kindPath(g.kind)], [g.name, gamePath(g)]],
            data: [
                {
                    '@context': 'https://schema.org',
                    '@type': 'VideoGame',
                    name: g.name,
                    description: g.text,
                    url,
                    ...(image && { image: `${site.origin}/lobby/banners/${image.file}` }),
                    genre: g.kind.h1,
                    inLanguage: 'bg',
                    gamePlatform: 'Web browser',
                    operatingSystem: 'Any',
                    applicationCategory: 'Game',
                    playMode: g.online ? ['SinglePlayer', 'MultiPlayer'] : 'SinglePlayer',
                    isAccessibleForFree: true,
                    offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
                },
            ],
            body: (up) => `<div class="hero${shown ? ' with-picture' : ''}">
<div>
<h1>${esc(g.name)}</h1>
<p class="lead">${esc(g.tagline)}</p>
<a class="play" href="${up}play.html?game=${encodeURIComponent(g.id)}" rel="nofollow">Играй безплатно</a>
<ul class="facts"><li><b>Вид:</b> <a href="${up}${kindPath(g.kind)}">${esc(g.kind.h1)}</a></li>${g.online ? '<li><b>Онлайн:</b> да, с други хора</li>' : ''}<li><b>Инсталиране:</b> не е нужно</li></ul>
</div>
${shown ? `<img src="${up}lobby/banners/${shown.file}" width="${shown.width}" height="${shown.height}" alt="${esc(`${g.name} – картина от играта`)}">` : ''}
</div>
<h2>За играта</h2>
<div class="prose">${paragraphs([g.about, g.text])}</div>
${g.rules.length ? `<h2>${esc(g.name)}: правила и управление</h2>\n<ol class="rules prose">${g.rules.map((r) => `<li>${esc(r)}</li>`).join('\n')}</ol>` : ''}
${g.history ? `<h2>История</h2>\n<div class="prose">${paragraphs([g.history])}</div>` : ''}
${g.tip ? `<h2>Съвет за начало</h2>\n<p class="tip prose">${esc(g.tip)}</p>` : ''}
<h2>Още игри</h2>
${cards(g.related, up, 'h3')}`,
        });
    });
    return [all, about, contact, ...kindPages, ...gamePages];
}

/** The AdSense account tag (app/src/core/ads/ads.json), as on the other pages; empty without an account. */
function adsenseTag() {
    const { client } = JSON.parse(readFileSync(join(ROOT, 'app/src/core/ads/ads.json'), 'utf8'));
    return /^ca-pub-\d+$/.test(client ?? '') ? `<meta name="google-adsense-account" content="${client}">` : '';
}

/** The lobby's title, description and preview for search engines and shared links (lobby/build.mjs puts them in its <head>). */
export function lobbyHead({ site } = readSite()) {
    const url = `${site.origin}/lobby/`;
    return `<title>${esc(site.home.title)}</title>
    <meta name="description" content="${esc(site.home.description)}">
    <link rel="canonical" href="${url}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="${esc(site.brand)}">
    <meta property="og:locale" content="bg_BG">
    <meta property="og:title" content="${esc(site.home.title)}">
    <meta property="og:description" content="${esc(site.home.description)}">
    <meta property="og:url" content="${url}">
    <meta property="og:image" content="${site.origin}/lobby/banners/section-cards-panorama.webp">
    <meta name="twitter:card" content="summary_large_image">
    ${ld({ '@context': 'https://schema.org', '@type': 'WebSite', name: site.brand, url, inLanguage: 'bg', description: site.home.description })}`;
}

/** The text at the end of the lobby's first tab: static in index.html, moved into the tab by LobbyPage. */
export function lobbyIntro({ site, kinds } = readSite()) {
    return `<section id="site-intro" class="site-intro">
        <h2>${esc(site.all.h1)}</h2>
        <div class="site-intro-text">${paragraphs(site.about.intro)}</div>
        <ul>${[['Всички игри', 'igri/'], ...kinds.map((k) => [k.h1, `igri/${k.slug}/`])].map(([name, to]) => `<li><a href="../${to}">${esc(name)}</a></li>`).join('')}</ul>
    </section>`;
}

/**
 * Description, rules and history of every game for the backs of the lobby's banners: in the HTML from the start, moved
 * behind the banners by lobby/src/view/InfoCards.ts.
 */
export function lobbyAbout({ games } = readSite()) {
    const article = (g) => `<article class="about" data-about="${esc(g.id)}" hidden="until-found">
<h3>${esc(g.name)}</h3>
<div class="about-body">
<h4>За играта</h4>
${paragraphs([g.about, g.text])}
${g.rules.length ? `<h4>Правила</h4>\n<ol>${g.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>` : ''}
${g.history ? `<h4>История</h4>\n${paragraphs([g.history])}` : ''}
<p class="about-links"><a class="about-play" href="../play.html?game=${encodeURIComponent(g.id)}" rel="nofollow">Играй</a> <a href="../igri/${g.slug}/">Още за ${esc(g.name)}</a></p>
</div>
</article>`;
    return `<div id="game-about">\n${games.map(article).join('\n')}\n</div>`;
}

export function sitemap(origin, paths) {
    const urls = ['lobby/', ...paths, 'lobby/privacy.html'].map((p) => `    <url><loc>${origin}/${p}</loc></url>`);
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

/** Everything may be read; the backoffice is not for search engines. */
export const robots = (origin) => `User-agent: *\nDisallow: /lobby/backoffice/\n\nSitemap: ${origin}/sitemap.xml\n`;

export function build(out) {
    const model = readSite();
    const version = (process.env.GITHUB_SHA ?? `local-${Date.now()}`).slice(0, 12);
    const list = pages(model, adsenseTag(), version);
    for (const folder of ['igri', 'za-nas', 'kontakti']) rmSync(join(out, folder), { recursive: true, force: true });
    for (const { path, html } of list) {
        const file = join(out, path, 'index.html');
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, html);
    }
    copyFileSync(join(SITE, 'site.css'), join(out, 'igri/site.css'));
    writeFileSync(join(out, 'sitemap.xml'), sitemap(model.site.origin, list.map((p) => p.path)));
    writeFileSync(join(out, 'robots.txt'), robots(model.site.origin));
    return list;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const out = resolve(process.argv[2] ?? join(ROOT, 'app/dist'));
    console.log(`✓ site: ${build(out).length} pages, robots.txt and sitemap.xml → ${out}`);
}
